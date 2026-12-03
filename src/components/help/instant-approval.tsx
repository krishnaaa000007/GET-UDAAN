/**
 * "Jaldi approval chahiye?" card for partners waiting for approval: WhatsApp (pre-filled) or call the support team.
 * Shown right after applying and on the "application under review" screen. Hidden when no support number is set.
 */
import { Zap } from "lucide-react";
import { Highlight } from "@/components/ui/basics";
import t from "@/content/hi-Latn/partner.json";
import type { SupportLinks } from "@/server/settings";
import { SupportActions } from "./support-actions";

const c = t.apply.instant;

export function InstantApproval({ links, number, email }: { links: SupportLinks; number?: string; email?: string }) {
  if (!links.whatsapp && !links.call) return null;
  const msg = c.waText + (email ? ` ${c.waEmail.replace("{email}", email)}` : "");
  const withText = { ...links, whatsapp: links.whatsapp && `${links.whatsapp.split("?")[0]}?text=${encodeURIComponent(msg)}`, email: undefined };
  return (
    <div className="flex w-full max-w-reading flex-col items-center gap-3 rounded-lg border-2 border-gold bg-gold-soft p-5 text-center">
      <span className="inline-flex items-center gap-1.5 rounded-pill bg-gold-chip px-3 py-1 type-label text-on-gold">
        <Zap aria-hidden className="size-4" strokeWidth={2} />
        {c.chip}
      </span>
      <h3 className="type-heading text-ink">
        <Highlight text={c.title} />
      </h3>
      <p className="text-ink-muted">{c.text}</p>
      <SupportActions links={withText} labels={{ whatsapp: c.whatsapp, call: c.call }} className="w-full justify-center" />
      {number && <p className="type-small text-ink-muted">{c.numberLine.replace("{number}", number)}</p>}
    </div>
  );
}
