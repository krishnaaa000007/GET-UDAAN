/**
 * Support buttons: WhatsApp (pre-filled message), Call and Email. Each button shows only when that contact is set
 * in Admin → Settings. No hooks, so it works inside server and client components.
 */
import { Mail, MessageCircle, Phone } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { SupportLinks } from "@/server/settings";

export function SupportActions({
  links,
  labels,
  primary = "whatsapp",
  className,
}: {
  links: SupportLinks;
  labels: { whatsapp: string; call: string; email?: string };
  /** Which button is the gold one. "none" = all outline (when another gold button is already on screen). */
  primary?: "whatsapp" | "none";
  className?: string;
}) {
  const items = [
    links.whatsapp && { href: links.whatsapp, label: labels.whatsapp, icon: MessageCircle, gold: primary === "whatsapp", external: true, cta: "support_whatsapp" },
    links.call && { href: links.call, label: labels.call, icon: Phone, gold: false, external: false, cta: "support_call" },
    links.email && labels.email && { href: links.email, label: labels.email, icon: Mail, gold: false, external: false, cta: "support_email" },
  ].filter((x): x is Exclude<typeof x, undefined | "" | false> => !!x);
  if (!items.length) return null;
  return (
    <div className={cn("flex flex-col gap-2 sm:flex-row sm:flex-wrap", className)}>
      {items.map((it) => (
        <a
          key={it.href}
          href={it.href}
          {...(it.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          data-cta={it.cta}
          className={buttonClass({ variant: it.gold ? "primary" : "secondary", size: "md", className: "w-full sm:w-auto" })}>
          <it.icon aria-hidden className="size-5" strokeWidth={2} />
          <span>{it.label}</span>
        </a>
      ))}
    </div>
  );
}
