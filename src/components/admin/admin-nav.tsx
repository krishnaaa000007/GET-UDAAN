"use client";

/**
 * Admin navigation: grouped sidebar links with a clear active state.
 *  - Desktop (lg+): rendered inside the fixed left sidebar.
 *  - Phone/tablet: a "Menu" button in the top bar opens the same list as a drawer from the left.
 * The active item is the longest matching path, so /admin/partners/team marks "Team tree", not "Partners".
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  FileText,
  GitFork,
  LayoutDashboard,
  Menu,
  MessagesSquare,
  ReceiptIndianRupee,
  Settings,
  ShoppingBag,
  Tag,
  Undo2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

type Item = { href: string; label: string; icon: LucideIcon };
type Group = { title?: string; items: Item[] };

export const ADMIN_NAV: Group[] = [
  { items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }] },
  {
    title: "Sales",
    items: [
      { href: "/admin/orders", label: "Orders", icon: ShoppingBag },
      { href: "/admin/refunds", label: "Refunds", icon: Undo2 },
      { href: "/admin/pricing", label: "Pricing & coupons", icon: Tag },
    ],
  },
  {
    title: "Partners",
    items: [
      { href: "/admin/partners", label: "Partners", icon: Users },
      { href: "/admin/partners/team", label: "Team tree", icon: GitFork },
      { href: "/admin/payouts", label: "Withdrawals", icon: Wallet },
      { href: "/admin/ledger", label: "Partner ledger", icon: ReceiptIndianRupee },
    ],
  },
  {
    title: "Customers",
    items: [
      { href: "/admin/students", label: "Students", icon: Users },
      { href: "/admin/projects", label: "Done-for-you projects", icon: MessagesSquare },
    ],
  },
  {
    title: "Content",
    items: [
      { href: "/admin/courses", label: "Courses", icon: BookOpen },
      { href: "/admin/content", label: "Landing content", icon: FileText },
    ],
  },
  { title: "System", items: [{ href: "/admin/settings", label: "Settings", icon: Settings }] },
];

const ALL = ADMIN_NAV.flatMap((g) => g.items);

function activeHref(pathname: string) {
  return ALL.filter((i) => (i.href === "/admin" ? pathname === "/admin" : pathname === i.href || pathname.startsWith(`${i.href}/`))).sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/** Counts shown as small badges next to a link (e.g. applications waiting for review). */
export type NavBadges = Partial<Record<string, number>>;

function NavList({ badges, onNavigate }: { badges: NavBadges; onNavigate?: () => void }) {
  const active = activeHref(usePathname());
  return (
    <nav aria-label="Admin" className="flex flex-col gap-4">
      {ADMIN_NAV.map((g, gi) => (
        <div key={g.title ?? gi}>
          {g.title && <p className="type-small mb-1 px-3 font-semibold text-ink-muted">{g.title}</p>}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((it) => {
              const on = it.href === active;
              const n = badges[it.href];
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    onClick={onNavigate}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "flex min-h-10 items-center gap-3 rounded-pill px-3 text-sm font-medium transition-colors duration-150",
                      on ? "bg-gold font-bold text-on-gold" : "text-ink-muted hover:bg-surface-raised hover:text-ink",
                    )}
                  >
                    <it.icon aria-hidden className="size-5 flex-none" />
                    <span className="flex-1 truncate">{it.label}</span>
                    {!!n && (
                      <span className={cn("rounded-pill px-2 text-xs font-bold tabular-nums", on ? "bg-on-gold text-gold" : "bg-gold text-on-gold")} aria-label={`${n} waiting`}>
                        {n}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Desktop sidebar list. */
export function AdminSidebarNav({ badges }: { badges: NavBadges }) {
  return <NavList badges={badges} />;
}

/** Phone/tablet: menu button + slide-in drawer with the same list. `footer` = account box. */
export function AdminDrawer({ badges, header, footer }: { badges: NavBadges; header: React.ReactNode; footer: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const current = ALL.find((i) => i.href === activeHref(pathname));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="admin-drawer"
        aria-label={`Open admin menu. Current page: ${current?.label ?? "Admin"}`}
        className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-line px-3 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-surface-raised"
      >
        <Menu aria-hidden className="size-5" />
        <span className="max-w-40 truncate">{current?.label ?? "Menu"}</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-bezel/60" />
          <div id="admin-drawer" role="dialog" aria-modal="true" aria-label="Admin menu" data-theme="night" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-surface shadow-lift">
            <div className="flex h-14 items-center justify-between gap-2 border-b border-line px-4">
              {header}
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="grid size-11 place-items-center rounded-md text-ink-muted hover:bg-surface-raised hover:text-ink">
                <X aria-hidden className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              <NavList badges={badges} onNavigate={() => setOpen(false)} />
            </div>
            {footer}
          </div>
        </div>
      )}
    </>
  );
}
