/**
 * Help bot (free, no AI): ready answers to the important questions for students and partners, a search box,
 * and a "talk to support" step with WhatsApp / call / email. Answers come from the same FAQ text as the home
 * page and the Partners page (plus a few extras in help.json), with numbers filled from Admin → Settings.
 * Server part: builds the answers. The floating button and panel are in help-bot-widget.tsx.
 */
import { PARTNER_RULES, releaseLabel } from "@/config/partners";
import help from "@/content/hi-Latn/help.json";
import landing from "@/content/hi-Latn/landing.json";
import partner from "@/content/hi-Latn/partner.json";
import { formatINR } from "@/lib/money";
import { listProducts } from "@/server/catalog";
import { getSettings, supportLinks } from "@/server/settings";
import { HelpBotWidget, type HelpItem } from "./help-bot-widget";

export async function HelpBot({ place, defaultTab }: { place: "public" | "app"; defaultTab?: "student" | "partner" }) {
  const [s, products] = await Promise.all([getSettings(), listProducts().catch(() => [])]);
  const maxPct = Math.round(Math.max(0, ...products.filter((p) => p.product.kind !== "ADDON").map((p) => p.product.defaultCommissionBps)) / 100);
  const fill = (str: string) =>
    str
      .replaceAll("{days}", String(s.refundWindowDays))
      .replaceAll("{release}", releaseLabel(s.commissionReleaseMinutes))
      .replaceAll("{payoutTime}", s.payoutTimeText || "kuch working days")
      .replaceAll("{approval}", PARTNER_RULES.approvalTargetHours)
      .replaceAll("{min}", formatINR(s.minWithdrawalPaise))
      .replaceAll("{pct}", String(maxPct))
      .replaceAll("{window}", String(s.attributionWindowDays));
  const build = (list: { q: string; a: string; k?: string }[]): HelpItem[] => list.map((i) => ({ q: fill(i.q), a: fill(i.a), k: i.k ?? "" }));

  return (
    <HelpBotWidget
      place={place}
      defaultTab={defaultTab}
      items={{ student: build([...help.student, ...landing.faq.items]), partner: build([...help.partner, ...partner.landing.faq.items]) }}
      support={{ student: supportLinks(s, help.support.waStudent), partner: supportLinks(s, help.support.waPartner) }}
    />
  );
}
