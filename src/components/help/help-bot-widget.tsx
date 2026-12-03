"use client";

/**
 * Floating "Help" button + panel. Pick Course / Partner, tap a question (or search), read the answer, and
 * if that didn't help, one tap to WhatsApp / call / email the team. No AI, no network calls: everything is
 * sent with the page, so it opens instantly even on slow 4G.
 */
import { ArrowLeft, CircleHelp, Search, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Highlight } from "@/components/ui/basics";
import { buttonClass } from "@/components/ui/button";
import help from "@/content/hi-Latn/help.json";
import { cn } from "@/lib/cn";
import type { SupportLinks } from "@/server/settings";
import { SupportActions } from "./support-actions";

export type HelpItem = { q: string; a: string; k: string };
type Tab = "student" | "partner";
type View = { kind: "list" } | { kind: "answer"; item: HelpItem } | { kind: "support" };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s]/g, " ");

/** Questions that share the most words with what was typed, best first. */
function searchItems(items: HelpItem[], query: string): HelpItem[] {
  const words = norm(query).split(/\s+/).filter((w) => w.length >= 3);
  if (!words.length) return items;
  return items
    .map((it) => {
      const q = norm(it.q + " " + it.k);
      const a = norm(it.a);
      return { it, score: words.reduce((n, w) => n + (q.includes(w) ? 3 : a.includes(w) ? 1 : 0), 0) };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .map((x) => x.it);
}

export function HelpBotWidget({
  place,
  defaultTab,
  items,
  support,
}: {
  place: "public" | "app";
  defaultTab?: Tab;
  items: Record<Tab, HelpItem[]>;
  support: Record<Tab, SupportLinks>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const [view, setView] = useState<View>({ kind: "list" });
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  // Until the person picks a tab: Partner on partner pages, Course everywhere else.
  const active: Tab = tab ?? defaultTab ?? (pathname?.startsWith("/partner") ? "partner" : "student");
  const results = useMemo(() => searchItems(items[active], query), [items, active, query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    openerRef.current?.focus();
  }
  function pickTab(t: Tab) {
    setTab(t);
    setView({ kind: "list" });
  }

  // Above the mobile sticky buy bar (public) or the bottom tab bar (apps).
  const lift = place === "public" ? "bottom-24 md:bottom-6" : "bottom-24 lg:bottom-6";
  const links = support[active];

  return (
    <>
      {!open && (
        <button
          ref={openerRef}
          type="button"
          onClick={() => {
            setOpen(true);
            setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 50);
          }}
          aria-label={help.openLabel}
          data-cta="help_open"
          className={cn(
            "fixed right-4 z-40 inline-flex min-h-12 items-center gap-2 rounded-pill bg-ink px-4 font-semibold text-surface shadow-lift transition-transform duration-150 ease-(--ease-out) active:scale-[.98] [body:has(dialog[open])_&]:hidden",
            lift,
          )}>
          <CircleHelp aria-hidden className="size-5" strokeWidth={2} />
          {help.open}
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className={cn(
            "fixed inset-x-2 z-40 flex max-h-[min(640px,calc(100dvh-9rem))] flex-col overflow-hidden rounded-sheet border border-line bg-surface-raised shadow-lift sm:inset-x-auto sm:right-4 sm:w-[380px]",
            lift,
          )}>
          <header data-theme="night" className="flex items-start gap-3 bg-surface px-4 pb-3 pt-4">
            <div className="flex-1">
              <h2 id={titleId} className="type-title text-ink">
                <Highlight text={help.title} />
              </h2>
              <p className="type-small text-ink-muted">{help.sub}</p>
            </div>
            <button type="button" onClick={close} aria-label={help.close} className="-mr-1 inline-flex size-11 items-center justify-center rounded-pill text-ink hover:bg-surface-raised">
              <X aria-hidden className="size-5" strokeWidth={2} />
            </button>
          </header>

          <div role="tablist" aria-label={help.tabs.label} className="mx-4 mt-3 grid grid-cols-2 rounded-pill border border-line bg-surface-sunken p-1 text-sm font-semibold">
            {(["student", "partner"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={t === active}
                onClick={() => pickTab(t)}
                className={cn("min-h-10 rounded-pill px-3 transition-colors", t === active ? "bg-gold text-on-gold" : "text-ink-muted hover:text-ink")}>
                {help.tabs[t]}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3" aria-live="polite">
            {view.kind === "list" && (
              <>
                <label className="relative mb-3 block">
                  <span className="sr-only">{help.searchLabel}</span>
                  <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-muted" strokeWidth={2} />
                  <input ref={searchRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={help.search} className="field pl-10" />
                </label>
                {results.length ? (
                  <ul className="flex flex-col gap-2">
                    {results.map((it) => (
                      <li key={it.q}>
                        <button
                          type="button"
                          onClick={() => setView({ kind: "answer", item: it })}
                          className="w-full rounded-md border border-line bg-surface px-3 py-2.5 text-left text-[15px] font-medium text-ink transition-colors hover:border-ink/40">
                          {it.q}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-md bg-surface-sunken p-3 text-ink-muted">{help.noMatch}</p>
                )}
              </>
            )}

            {view.kind === "answer" && (
              <div className="flex flex-col gap-3">
                <p className="ml-auto max-w-[85%] rounded-lg rounded-br-sm bg-gold-soft px-3 py-2 text-[15px] font-medium text-ink">{view.item.q}</p>
                <p className="max-w-[92%] rounded-lg rounded-bl-sm border border-line bg-surface px-3 py-2 text-[15px] leading-relaxed text-ink">{view.item.a}</p>
                <BackLink onClick={() => setView({ kind: "list" })} />
              </div>
            )}

            {view.kind === "support" && (
              <div className="flex flex-col gap-3">
                <h3 className="type-title text-ink">{help.support.title}</h3>
                <p className="type-small text-ink-muted">{help.support.sub}</p>
                <SupportActions links={links} labels={{ whatsapp: help.support.whatsapp, call: help.support.call, email: help.support.email }} className="sm:flex-col" />
                <BackLink onClick={() => setView({ kind: "list" })} />
              </div>
            )}
          </div>

          {view.kind !== "support" && (links.whatsapp || links.call || links.email) && (
            <footer className="flex flex-col gap-2 border-t border-line px-4 py-3">
              <span className="type-small text-center text-ink-muted">{help.stillStuck}</span>
              <button type="button" onClick={() => setView({ kind: "support" })} data-cta="help_support" className={buttonClass({ variant: "secondary", size: "sm", block: true })}>
                {help.talk}
              </button>
            </footer>
          )}
        </section>
      )}
    </>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold text-gold-text underline decoration-2 underline-offset-4 hover:decoration-transparent">
      <ArrowLeft aria-hidden className="size-4" strokeWidth={2.5} />
      {help.back}
    </button>
  );
}
