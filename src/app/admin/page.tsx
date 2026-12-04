import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, GraduationCap, IndianRupee, ShoppingBag, Undo2, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { CountChart, RevenueChart } from "@/components/charts/admin-charts";
import { db } from "@/lib/db";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/money";
import { formatIST } from "@/lib/time";
import { getAdminDashboard, getAdminOverview } from "@/server/admin-stats";
import { approveDueCommissions } from "@/server/partners";

const RANGES = [7, 30, 90] as const;
/** Whole rupees for big KPI numbers (₹41,941 instead of ₹41,941.40). */
const inr0 = (paise: number) => formatINR(Math.round(paise / 100) * 100);

/** "↑ 12% vs previous 30 days". Up is good for most numbers; for refunds pass good="down". Never red. */
function Change({ pct, days, good = "up" }: { pct: number | null; days: number; good?: "up" | "down" }) {
  if (pct === null) return <p className="type-small text-ink-muted">No earlier data to compare</p>;
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const positive = (up && good === "up") || (!up && good === "down");
  return (
    <p className="type-small flex items-center gap-1 text-ink-muted">
      <span className={cn("inline-flex items-center font-semibold", positive && pct !== 0 ? "text-success" : "text-ink-muted")}>
        <Icon aria-hidden className="size-4" />
        {Math.abs(pct)}%
      </span>
      vs prior {days} days
    </p>
  );
}

function Kpi({ icon: Icon, label, value, sub, children }: { icon: LucideIcon; label: string; value: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col gap-2 p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-9 flex-none place-items-center rounded-md bg-gold-soft text-gold-text">
          <Icon className="size-5" />
        </span>
        <p className="min-w-0 text-sm font-medium text-ink-muted">{label}</p>
      </div>
      <p className="font-display text-2xl leading-none font-bold tabular-nums sm:text-3xl">{value}</p>
      {sub && <p className="type-small text-ink-muted">{sub}</p>}
      {children}
    </div>
  );
}

function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("card p-5", className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default async function AdminHome({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const days = RANGES.find((r) => String(r) === sp.range) ?? 30;
  const partnerId = typeof sp.partner === "string" && sp.partner ? sp.partner : undefined;
  await approveDueCommissions();
  const [d, o, recent, partners] = await Promise.all([
    getAdminDashboard(days, partnerId),
    getAdminOverview(days, partnerId),
    db.order.findMany({ where: { status: { not: "CREATED" }, ...(partnerId ? { partnerId } : {}) }, orderBy: { createdAt: "desc" }, take: 8, include: { partner: { select: { code: true } }, items: { select: { name: true } } } }),
    db.partner.findMany({ where: { status: "APPROVED" }, select: { id: true, code: true }, orderBy: { code: "asc" } }),
  ]);
  const k = d.kpi;
  const m = o.money;
  const top = o.funnel[0].count || 1;
  const filterName = partnerId ? partners.find((p) => p.id === partnerId)?.code : null;
  const rangeHref = (r: number) => `/admin?range=${r}${partnerId ? `&partner=${partnerId}` : ""}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Dashboard</h1>
          <p className="text-sm text-ink-muted">
            Last {days} days{filterName ? ` • sales via partner ${filterName}` : ""} • updated {formatIST(new Date(), "time")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Date range" className="inline-flex rounded-pill border border-line bg-surface-raised p-1 text-sm font-semibold">
            {RANGES.map((r) => (
              <Link
                key={r}
                href={rangeHref(r)}
                aria-current={r === days ? "true" : undefined}
                className={cn("inline-flex min-h-9 items-center rounded-pill px-4 transition-colors duration-150", r === days ? "bg-ink text-surface" : "text-ink-muted hover:text-ink")}
              >
                {r} days
              </Link>
            ))}
          </div>
          <form className="flex gap-2 text-sm">
            <input type="hidden" name="range" value={days} />
            <select name="partner" defaultValue={partnerId ?? ""} aria-label="Sales source" className="field min-h-10 w-auto text-sm">
              <option value="">All sources</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  Partner: {p.code}
                </option>
              ))}
            </select>
            <button className="btn-ghost min-h-10 text-sm">Apply</button>
          </form>
        </div>
      </div>

      {(o.todo.pendingPartners > 0 || o.todo.openPayouts > 0) && (
        <div className="flex flex-wrap gap-2 text-sm">
          {o.todo.pendingPartners > 0 && (
            <Link href="/admin/partners" className="rounded-pill bg-gold-soft px-3 py-1.5 font-semibold text-gold-text">
              {o.todo.pendingPartners} re-application(s) to review →
            </Link>
          )}
          {o.todo.openPayouts > 0 && (
            <Link href="/admin/payouts" className="rounded-pill bg-gold-soft px-3 py-1.5 font-semibold text-gold-text">
              {o.todo.openPayouts} withdrawal request(s) →
            </Link>
          )}
        </div>
      )}

      {/* KPI cards */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" aria-label="Key numbers">
        <Kpi icon={IndianRupee} label="Revenue" value={inr0(k.revenue.value)} sub="Gross sales (incl. GST)">
          <Change pct={k.revenue.change} days={days} />
        </Kpi>
        <Kpi icon={ShoppingBag} label="Orders" value={k.orders.value.toLocaleString("en-IN")} sub={`Avg order ${inr0(k.orders.avgPaise)}`}>
          <Change pct={k.orders.change} days={days} />
        </Kpi>
        <Kpi icon={GraduationCap} label="Students" value={k.students.total.toLocaleString("en-IN")} sub={`${k.students.new.toLocaleString("en-IN")} new sign-ups`}>
          <Change pct={k.students.change} days={days} />
        </Kpi>
        <Kpi icon={Users} label="Active partners" value={k.partners.total.toLocaleString("en-IN")} sub={`${k.partners.new.toLocaleString("en-IN")} new applications`}>
          <Change pct={k.partners.change} days={days} />
        </Kpi>
        <Kpi icon={Undo2} label="Refunds" value={k.refunds.count.toLocaleString("en-IN")} sub={`${formatINR(k.refunds.amountPaise)} • ${k.refunds.ratePct}% of orders`}>
          <Change pct={k.refunds.change} days={days} good="down" />
        </Kpi>
      </section>

      <Panel title="Revenue over time" action={<span className="text-sm text-ink-muted tabular-nums">{inr0(k.revenue.value)} total</span>}>
        <RevenueChart data={d.series.map((s) => ({ day: s.day, value: s.revenuePaise / 100 }))} label={`Daily revenue, last ${days} days`} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Orders per day" action={<Link href="/admin/orders" className="text-sm text-gold-text">All orders →</Link>}>
          <CountChart data={d.series.map((s) => ({ day: s.day, value: s.orders }))} label={`Paid orders per day, last ${days} days`} unit="Orders" />
        </Panel>
        <Panel title="New students per day" action={<Link href="/admin/students" className="text-sm text-gold-text">All students →</Link>}>
          <CountChart data={d.series.map((s) => ({ day: s.day, value: s.signups }))} label={`New student sign-ups per day, last ${days} days`} unit="Sign-ups" tone="neutral" />
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Panel title="Top partners" className="lg:col-span-3" action={<Link href="/admin/partners" className="text-sm text-gold-text">All partners →</Link>}>
          {d.topPartners.length === 0 ? (
            <p className="text-sm text-ink-muted">No partner clicks or sales in the last {days} days.</p>
          ) : (
            <div className="-mx-5 overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="border-b border-line text-left text-xs text-ink-muted">
                  <tr>
                    {["Partner", "Clicks", "Sales", "Sales value", "Earned"].map((h, i) => (
                      <th key={h} className={cn("px-5 py-2 font-medium", i > 0 && "text-right")}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {d.topPartners.map((p) => (
                    <tr key={p.id}>
                      <td className="px-5 py-2.5">
                        <span className="font-semibold">{p.code ?? "—"}</span> <span className="text-ink-muted">{p.displayName}</span>
                      </td>
                      <td className="px-5 py-2.5 text-right tabular-nums">{p.clicks.toLocaleString("en-IN")}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums">{p.sales.toLocaleString("en-IN")}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums">{formatINR(p.salesPaise)}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums">{formatINR(p.earnedPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Money split" className="lg:col-span-2">
          <dl className="divide-y divide-line text-sm">
            {(
              [
                ["Gross sales", m.gross, `${m.orders} orders`],
                ["GST collected", -m.tax, ""],
                ["Gateway fees", -m.fees, ""],
                ["Refunds", -m.refunded, ""],
                ["Net revenue", m.net, "after GST, fees, refunds"],
                ["Partner share", -m.partnerShare, "commissions (not reversed)"],
                ["Our share", m.ourShare, "net − partner share"],
              ] as const
            ).map(([label, v, hint]) => (
              <div key={label} className={cn("flex items-baseline justify-between gap-3 py-2", (label === "Net revenue" || label === "Our share") && "font-semibold")}>
                <dt>
                  {label}
                  {hint && <span className="block text-xs font-normal text-ink-muted">{hint}</span>}
                </dt>
                <dd className="tabular-nums">{v < 0 ? `− ${formatINR(-v)}` : formatINR(v)}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Funnel">
          <ul className="space-y-3">
            {o.funnel.map((f, i) => {
              const prev = i > 0 ? o.funnel[i - 1].count : null;
              return (
                <li key={f.step}>
                  <div className="flex justify-between text-sm">
                    <span>{f.step}</span>
                    <span className="tabular-nums">
                      {f.count.toLocaleString("en-IN")}
                      {prev ? <span className="ml-2 text-xs text-ink-muted">{((f.count / prev) * 100).toFixed(1)}% of prev</span> : null}
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-pill bg-surface-sunken">
                    <div className="h-2 rounded-pill bg-gold" style={{ width: `${Math.max(1, (f.count / top) * 100)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-ink-muted">Abandoned checkouts (30+ min, unpaid): {o.todo.abandoned}.</p>
        </Panel>
        <Panel title="Revenue by product">
          {o.byProduct.length === 0 ? (
            <p className="text-sm text-ink-muted">No sales in the last {days} days.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {o.byProduct.map((p) => (
                <li key={p.name} className="flex justify-between py-2">
                  <span>{p.name}</span>
                  <span className="tabular-nums">{formatINR(p.paise)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Recent orders" action={<Link href="/admin/orders" className="text-sm text-gold-text">All orders →</Link>}>
        {recent.length === 0 ? (
          <p className="text-sm text-ink-muted">No orders yet.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {recent.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate">
                    #{r.number} {r.name} — {r.items.map((i) => i.name).join(" + ")}
                  </span>
                  <span className="text-xs text-ink-muted">
                    {formatIST(r.createdAt)} • {r.status}
                    {r.partner ? ` • via ${r.partner.code}` : ""}
                  </span>
                </span>
                <span className="tabular-nums">{formatINR(r.totalPaise)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
