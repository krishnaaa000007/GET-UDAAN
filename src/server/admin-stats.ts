/** Numbers for the admin overview: revenue split and funnel, for a date range. */
import "server-only";
import { db } from "@/lib/db";
import { istDayKey } from "@/lib/time";

export async function getAdminOverview(days: number, partnerId?: string) {
  const since = new Date(Date.now() - days * 86_400_000);
  const pf = partnerId ? { partnerId } : {};
  const [paid, refunds, commissions, visitors, leads, checkouts, purchases, pendingPartners, openPayouts, abandoned] = await Promise.all([
    db.order.findMany({ where: { ...pf, paidAt: { gte: since }, status: { in: ["PAID", "REFUNDED", "PARTIALLY_REFUNDED"] } }, select: { totalPaise: true, taxPaise: true, gatewayFeePaise: true, items: { select: { name: true, unitPaise: true } } } }),
    db.refund.aggregate({ where: { status: "processed", createdAt: { gte: since }, ...(partnerId ? { order: { partnerId } } : {}) }, _sum: { amountPaise: true } }),
    db.commission.aggregate({ where: { ...pf, createdAt: { gte: since }, status: { not: "REVERSED" } }, _sum: { amountPaise: true } }),
    db.funnelEvent.findMany({ where: { ...pf, name: "page_view", createdAt: { gte: since } }, select: { visitorId: true }, distinct: ["visitorId"] }),
    db.lead.count({ where: { ...pf, createdAt: { gte: since } } }),
    db.funnelEvent.count({ where: { ...pf, name: "checkout_start", createdAt: { gte: since } } }),
    db.funnelEvent.count({ where: { ...pf, name: "payment_success", createdAt: { gte: since } } }),
    db.partner.count({ where: { status: "PENDING", adminNote: { not: null } } }), // re-applications after a rejection; new ones are auto-approved
    db.payout.count({ where: { status: { in: ["REQUESTED", "APPROVED"] } } }),
    db.checkout.count({ where: { status: { in: ["OPEN", "ABANDONED"] }, updatedAt: { gte: since, lte: new Date(Date.now() - 30 * 60_000) } } }),
  ]);

  const gross = paid.reduce((s, o) => s + o.totalPaise, 0);
  const tax = paid.reduce((s, o) => s + o.taxPaise, 0);
  const fees = paid.reduce((s, o) => s + (o.gatewayFeePaise ?? 0), 0);
  const refunded = refunds._sum.amountPaise ?? 0;
  const partnerShare = commissions._sum.amountPaise ?? 0;
  const net = gross - tax - fees - refunded;

  const byProduct = new Map<string, number>();
  for (const o of paid) for (const i of o.items) byProduct.set(i.name, (byProduct.get(i.name) ?? 0) + i.unitPaise);

  const funnel = [
    { step: "Visitors", count: visitors.length },
    { step: "Leads", count: leads },
    { step: "Checkouts", count: checkouts },
    { step: "Purchases", count: purchases },
  ];
  return {
    money: { gross, tax, fees, refunded, net, partnerShare, ourShare: net - partnerShare, orders: paid.length },
    byProduct: [...byProduct.entries()].map(([name, paise]) => ({ name, paise })).sort((a, b) => b.paise - a.paise),
    funnel,
    todo: { pendingPartners, openPayouts, abandoned },
  };
}

const PAID_LIKE = ["PAID", "REFUNDED", "PARTIALLY_REFUNDED"] as const;

/** % change from `prev` to `cur`; null when there is nothing to compare with. */
function delta(cur: number, prev: number) {
  return prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null;
}

/**
 * Dashboard numbers for the last `days` days (and the `days` before them, for the ↑/↓ change):
 * daily series for revenue, orders, refunds and new students (IST days), KPI totals and top partners.
 * Sales numbers follow the partner filter; student and partner counts are always site-wide.
 */
export async function getAdminDashboard(days: number, partnerId?: string) {
  const now = Date.now();
  const since = new Date(now - days * 86_400_000);
  const prevSince = new Date(now - 2 * days * 86_400_000);
  const pf = partnerId ? { partnerId } : {};

  const [orders, refunds, signups, studentsTotal, partnersTotal, partnersNew, partnersNewPrev, clicksBy, salesBy, earnedBy] = await Promise.all([
    db.order.findMany({ where: { ...pf, paidAt: { gte: prevSince }, status: { in: [...PAID_LIKE] } }, select: { paidAt: true, totalPaise: true } }),
    db.refund.findMany({ where: { status: "processed", createdAt: { gte: prevSince }, ...(partnerId ? { order: { partnerId } } : {}) }, select: { createdAt: true, amountPaise: true } }),
    db.user.findMany({ where: { createdAt: { gte: prevSince }, roles: { some: { role: "STUDENT" } } }, select: { createdAt: true } }),
    db.user.count({ where: { roles: { some: { role: "STUDENT" } } } }),
    db.partner.count({ where: { status: "APPROVED" } }),
    db.partner.count({ where: { createdAt: { gte: since } } }),
    db.partner.count({ where: { createdAt: { gte: prevSince, lt: since } } }),
    db.click.groupBy({ by: ["partnerId"], where: { createdAt: { gte: since }, isDuplicate: false }, _count: { _all: true } }),
    db.order.groupBy({ by: ["partnerId"], where: { partnerId: { not: null }, paidAt: { gte: since }, status: { in: [...PAID_LIKE] } }, _count: { _all: true }, _sum: { totalPaise: true } }),
    db.commission.groupBy({ by: ["partnerId"], where: { createdAt: { gte: since }, status: { not: "REVERSED" } }, _sum: { amountPaise: true } }),
  ]);

  // Daily buckets, oldest first.
  const series = new Map<string, { day: string; revenuePaise: number; orders: number; signups: number; refunds: number }>();
  for (let i = days - 1; i >= 0; i--) {
    const key = istDayKey(new Date(now - i * 86_400_000));
    series.set(key, { day: key, revenuePaise: 0, orders: 0, signups: 0, refunds: 0 });
  }
  const inCur = (d: Date) => d >= since;
  let revenue = 0, revenuePrev = 0, orderCount = 0, orderPrev = 0;
  for (const o of orders) {
    if (inCur(o.paidAt!)) {
      revenue += o.totalPaise;
      orderCount++;
      const s = series.get(istDayKey(o.paidAt!));
      if (s) { s.revenuePaise += o.totalPaise; s.orders++; }
    } else { revenuePrev += o.totalPaise; orderPrev++; }
  }
  let refundAmt = 0, refundCount = 0, refundPrev = 0;
  for (const r of refunds) {
    if (inCur(r.createdAt)) {
      refundAmt += r.amountPaise;
      refundCount++;
      const s = series.get(istDayKey(r.createdAt));
      if (s) s.refunds++;
    } else refundPrev++;
  }
  let newStudents = 0, newStudentsPrev = 0;
  for (const u of signups) {
    if (inCur(u.createdAt)) {
      newStudents++;
      const s = series.get(istDayKey(u.createdAt));
      if (s) s.signups++;
    } else newStudentsPrev++;
  }

  // Top partners in the period: by sales first, then clicks.
  const stats = new Map<string, { clicks: number; sales: number; salesPaise: number; earnedPaise: number }>();
  const row = (id: string) => stats.get(id) ?? stats.set(id, { clicks: 0, sales: 0, salesPaise: 0, earnedPaise: 0 }).get(id)!;
  for (const c of clicksBy) row(c.partnerId).clicks = c._count._all;
  for (const s of salesBy) if (s.partnerId) Object.assign(row(s.partnerId), { sales: s._count._all, salesPaise: s._sum.totalPaise ?? 0 });
  for (const e of earnedBy) row(e.partnerId).earnedPaise = e._sum.amountPaise ?? 0;
  const topIds = [...stats.entries()].sort((a, b) => b[1].sales - a[1].sales || b[1].clicks - a[1].clicks).slice(0, 5).map(([id]) => id);
  const names = await db.partner.findMany({ where: { id: { in: topIds } }, select: { id: true, code: true, displayName: true } });
  const topPartners = names
    .map((n) => ({ ...n, ...stats.get(n.id)! }))
    .sort((a, b) => topIds.indexOf(a.id) - topIds.indexOf(b.id));

  return {
    series: [...series.values()],
    kpi: {
      revenue: { value: revenue, change: delta(revenue, revenuePrev) },
      orders: { value: orderCount, change: delta(orderCount, orderPrev), avgPaise: orderCount ? Math.round(revenue / orderCount) : 0 },
      students: { total: studentsTotal, new: newStudents, change: delta(newStudents, newStudentsPrev) },
      partners: { total: partnersTotal, new: partnersNew, change: delta(partnersNew, partnersNewPrev) },
      refunds: { count: refundCount, amountPaise: refundAmt, ratePct: orderCount ? Math.round((refundCount / orderCount) * 1000) / 10 : 0, change: delta(refundCount, refundPrev) },
    },
    topPartners,
  };
}
