/**
 * ONE-TIME PRE-LAUNCH CLEANUP of a database (built for production).
 *
 *   npx tsx scripts/cleanup-prelaunch.ts --env-file=<file with POSTGRES_URL_NON_POOLING> --orders=14,16-26 [--drop-test-partner-apps] [--apply]
 *
 * Deletes:
 *  - the seed's demo data: every @example.com user (and their orders, enrolments, progress, sessions),
 *    demo partners (users @example.com) with their coupons, clicks, commissions, ledger, payouts, refunds;
 *  - the order numbers given in --orders (your own test purchases), with their items, commissions,
 *    refunds, invoices, checkouts, and the enrolments those orders granted;
 *  - with --drop-test-partner-apps: PENDING partner applications by the owners of those test orders;
 *  - the seed coupon WELCOME50.
 * Keeps everything else: real users, course, products, prices, settings, content, webhook log, analytics.
 * Resets FIRST100's used count to the number of kept paid orders that used it.
 *
 * Dry run by default (prints what would go). --apply writes a JSON backup of every row it deletes
 * to .local-backups/ first, then deletes everything in ONE transaction (all or nothing).
 */
import { config } from "dotenv";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { withSslCompat } from "../src/lib/db-url";

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const flag = (n: string) => process.argv.includes(`--${n}`);
const envFile = arg("env-file");
if (envFile) config({ path: envFile, quiet: true });
const url = process.env.POSTGRES_URL_NON_POOLING ?? process.env.DATABASE_URL;
if (!url) throw new Error("No database URL (pass --env-file with POSTGRES_URL_NON_POOLING)");
const apply = flag("apply");

const orderNumbers = (arg("orders") ?? "")
  .split(",")
  .filter(Boolean)
  .flatMap((p) => {
    const [a, b] = p.split("-").map(Number);
    return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a];
  });

const mask = (e: string) => {
  const [u, d] = e.split("@");
  return `${u.slice(0, 3)}***@${d}`;
};

async function main() {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: withSslCompat(url!) }) });
  try {
    // ── Select ──
    const demoUsers = await db.user.findMany({ where: { email: { endsWith: "@example.com" } }, select: { id: true, email: true } });
    const demoUserIds = demoUsers.map((u) => u.id);
    const testOrders = await db.order.findMany({ where: { number: { in: orderNumbers } }, select: { id: true, userId: true, email: true } });
    const testOwnerIds = [...new Set(testOrders.map((o) => o.userId).filter((x): x is string => !!x))];

    const partners = await db.partner.findMany({
      where: {
        OR: [{ userId: { in: demoUserIds } }, ...(flag("drop-test-partner-apps") ? [{ userId: { in: testOwnerIds }, status: "PENDING" as const }] : [])],
      },
      select: { id: true, code: true, displayName: true, status: true },
    });
    const partnerIds = partners.map((p) => p.id);

    const orders = await db.order.findMany({
      where: { OR: [{ number: { in: orderNumbers } }, { userId: { in: demoUserIds } }, { email: { endsWith: "@example.com" } }, { partnerId: { in: partnerIds } }] },
      select: { id: true, number: true, email: true, status: true },
      orderBy: { number: "asc" },
    });
    const orderIds = orders.map((o) => o.id);
    // Never touch a real person's paid order unless its number was listed explicitly.
    const unlisted = orders.filter((o) => !orderNumbers.includes(o.number) && !o.email.endsWith("@example.com") && o.status === "PAID");
    if (unlisted.length) throw new Error(`Refusing: would delete unlisted real paid orders ${unlisted.map((o) => "#" + o.number).join(", ")}`);

    const commissions = await db.commission.findMany({ where: { OR: [{ orderId: { in: orderIds } }, { partnerId: { in: partnerIds } }] } });
    const commissionIds = commissions.map((c) => c.id);
    const ledger = await db.partnerLedger.findMany({ where: { OR: [{ partnerId: { in: partnerIds } }, { commissionId: { in: commissionIds } }] } });
    const payouts = await db.payout.findMany({ where: { partnerId: { in: partnerIds } } });
    const refunds = await db.refund.findMany({ where: { orderId: { in: orderIds } } });
    const invoices = await db.invoice.findMany({ where: { orderId: { in: orderIds } } });
    const items = await db.orderItem.findMany({ where: { orderId: { in: orderIds } } });
    const serviceProjects = await db.serviceProject.findMany({ where: { orderId: { in: orderIds } }, select: { id: true } });
    // Enrolments: the demo users' (cascade with the user) + the ones granted by deleted orders for kept users.
    const enrollments = await db.enrollment.findMany({ where: { OR: [{ userId: { in: demoUserIds } }, { orderId: { in: orderIds } }] } });
    const testerEmails = [...new Set(testOrders.map((o) => o.email))];
    const checkouts = await db.checkout.findMany({ where: { OR: [{ orderId: { in: orderIds } }, { email: { endsWith: "@example.com" } }, { email: { in: testerEmails }, status: { not: "PAID" } }] } });
    const leads = await db.lead.findMany({ where: { OR: [{ email: { endsWith: "@example.com" } }, { partnerId: { in: partnerIds } }] } });
    const clicks = await db.click.count({ where: { partnerId: { in: partnerIds } } });
    const funnel = await db.funnelEvent.count({ where: { OR: [{ partnerId: { in: partnerIds } }, { userId: { in: demoUserIds } }] } });
    const coupons = await db.coupon.findMany({ where: { OR: [{ partnerId: { in: partnerIds } }, { code: "WELCOME50" }] } });

    const first100 = await db.coupon.findUnique({ where: { code: "FIRST100" } });
    const keptFirst100 = first100 ? await db.order.count({ where: { couponId: first100.id, status: "PAID", id: { notIn: orderIds } } }) : 0;

    // ── Report ──
    console.log(`\n${apply ? "APPLYING" : "DRY RUN"} — would delete:`);
    console.log(`  orders (${orders.length}): ${orders.map((o) => `#${o.number}`).join(" ")}`);
    console.log(`  demo users: ${demoUsers.length} (@example.com)`);
    console.log(`  partners: ${partners.map((p) => `${p.code ?? "-"} ${p.status} "${p.displayName}"`).join(" | ") || "none"}`);
    console.log(`  coupons: ${coupons.map((c) => c.code).join(", ") || "none"}`);
    console.log(`  enrolments ${enrollments.length} · commissions ${commissions.length} · ledger ${ledger.length} · payouts ${payouts.length} · refunds ${refunds.length} · invoices ${invoices.length}`);
    console.log(`  checkouts ${checkouts.length} · leads ${leads.length} · clicks ${clicks} · funnel events ${funnel}`);
    console.log(`  kept users who lose a test enrolment: ${[...new Set(enrollments.filter((e) => !demoUserIds.includes(e.userId)).map((e) => e.userId))].length}`);
    console.log(`  FIRST100 used count: ${first100?.usedCount ?? "-"} → ${keptFirst100}`);
    if (!apply) {
      console.log("\nNothing changed. Add --apply to delete (a backup is written first).");
      return;
    }

    // ── Backup ──
    const fullOrders = await db.order.findMany({ where: { id: { in: orderIds } } });
    const fullUsers = await db.user.findMany({ where: { id: { in: demoUserIds } }, include: { roles: true } });
    const fullPartners = await db.partner.findMany({ where: { id: { in: partnerIds } } });
    const dir = path.resolve(".local-backups");
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `prelaunch-cleanup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    writeFileSync(file, JSON.stringify({ orders: fullOrders, items, commissions, ledger, payouts, refunds, invoices, enrollments, checkouts, leads, coupons, partners: fullPartners, users: fullUsers }, null, 1));
    console.log(`\nBackup written: ${file}`);

    // ── Delete (one transaction) ──
    await db.$transaction(
      async (tx) => {
        await tx.partnerLedger.deleteMany({ where: { id: { in: ledger.map((l) => l.id) } } });
        await tx.payout.deleteMany({ where: { id: { in: payouts.map((p) => p.id) } } });
        await tx.commission.deleteMany({ where: { id: { in: commissionIds }, sourceCommissionId: { not: null } } });
        await tx.commission.deleteMany({ where: { id: { in: commissionIds } } });
        await tx.refund.deleteMany({ where: { orderId: { in: orderIds } } });
        await tx.invoice.deleteMany({ where: { orderId: { in: orderIds } } });
        await tx.serviceProject.deleteMany({ where: { id: { in: serviceProjects.map((s) => s.id) } } });
        await tx.enrollment.deleteMany({ where: { id: { in: enrollments.map((e) => e.id) } } });
        await tx.checkout.deleteMany({ where: { id: { in: checkouts.map((c) => c.id) } } });
        await tx.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
        await tx.order.deleteMany({ where: { id: { in: orderIds } } });
        await tx.lead.deleteMany({ where: { id: { in: leads.map((l) => l.id) } } });
        await tx.funnelEvent.deleteMany({ where: { OR: [{ partnerId: { in: partnerIds } }, { userId: { in: demoUserIds } }] } });
        await tx.coupon.deleteMany({ where: { id: { in: coupons.map((c) => c.id) } } });
        await tx.partner.updateMany({ where: { referredByPartnerId: { in: partnerIds } }, data: { referredByPartnerId: null } });
        await tx.partner.deleteMany({ where: { id: { in: partnerIds } } }); // clicks + rates cascade
        await tx.user.deleteMany({ where: { id: { in: demoUserIds } } }); // roles, sessions, progress, playback cascade
        if (first100) await tx.coupon.update({ where: { id: first100.id }, data: { usedCount: keptFirst100 } });
      },
      { timeout: 120_000 },
    );
    console.log("Done: deleted in one transaction.");
    console.log(`Remaining: ${await db.order.count()} orders, ${await db.user.count()} users, ${await db.partner.count()} partners.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
