"use client";

/**
 * Admin dashboard charts (Recharts). Gold for the measured value, `line` for gridlines, muted ink for axes.
 * One series per chart, no legend — the card title names it.
 */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type DayPoint = { day: string; value: number };

const fmtDay = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const fmtInr = (rupees: number) => `₹${rupees.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const fmtInrShort = (rupees: number) => (rupees >= 100_000 ? `₹${(rupees / 100_000).toFixed(1)}L` : rupees >= 1000 ? `₹${(rupees / 1000).toFixed(rupees >= 10_000 ? 0 : 1)}k` : `₹${rupees}`);

const axis = { fill: "var(--ink-muted)", fontSize: 12 };

function Tip({ active, payload, money, unit }: { active?: boolean; payload?: readonly { payload: DayPoint }[]; money: boolean; unit: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="type-small rounded-sm border border-line bg-surface-raised px-3 py-2 text-ink shadow-lift">
      <div className="font-semibold">{fmtDay(p.day)}</div>
      <div className="text-ink-muted">
        {unit}: <span className="font-semibold text-ink">{money ? fmtInr(p.value) : p.value.toLocaleString("en-IN")}</span>
      </div>
    </div>
  );
}

/** Revenue over time: gold line over a soft gold area. `value` is in rupees. */
export function RevenueChart({ data, label }: { data: DayPoint[]; label: string }) {
  return (
    <div className="h-64 w-full" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="day" tickFormatter={fmtDay} tick={axis} axisLine={false} tickLine={false} minTickGap={32} />
          <YAxis tick={axis} tickFormatter={fmtInrShort} axisLine={false} tickLine={false} allowDecimals={false} width={56} />
          <Tooltip cursor={{ stroke: "var(--line)" }} content={(p) => <Tip active={p.active} payload={p.payload as never} money unit="Revenue" />} />
          <Area type="monotone" dataKey="value" stroke="var(--gold-deep)" strokeWidth={2.5} fill="var(--gold)" fillOpacity={0.18} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Daily counts as bars (orders, sign-ups). */
export function CountChart({ data, label, unit, tone = "gold" }: { data: DayPoint[]; label: string; unit: string; tone?: "gold" | "neutral" }) {
  return (
    <div className="h-48 w-full" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="day" tickFormatter={fmtDay} tick={axis} axisLine={false} tickLine={false} minTickGap={32} />
          <YAxis tick={axis} axisLine={false} tickLine={false} allowDecimals={false} width={32} />
          <Tooltip cursor={{ fill: "var(--surface-raised-2)" }} content={(p) => <Tip active={p.active} payload={p.payload as never} money={false} unit={unit} />} />
          <Bar dataKey="value" fill={tone === "gold" ? "var(--gold)" : "var(--ink-muted)"} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
