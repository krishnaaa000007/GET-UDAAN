/**
 * Admin shell: fixed navy sidebar on desktop (logo, grouped menu, account box),
 * a slim top bar with a menu drawer on phones/tablets. Every /admin page is server-side protected here.
 */
import Link from "next/link";
import type { Metadata } from "next";
import { House, LogOut } from "lucide-react";
import { AdminDrawer, AdminSidebarNav, type NavBadges } from "@/components/admin/admin-nav";
import { Logo } from "@/components/logo";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · Get Udaan" } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireAdmin();
  // Waiting work, shown as badges in the menu. Re-applications after a rejection are the only applications that need a person.
  const [toReview, openPayouts] = await Promise.all([
    db.partner.count({ where: { status: "PENDING", adminNote: { not: null } } }),
    db.payout.count({ where: { status: { in: ["REQUESTED", "APPROVED"] } } }),
  ]);
  const badges: NavBadges = { "/admin/partners": toReview, "/admin/payouts": openPayouts };
  const name = user.name?.trim() || user.email;

  const account = (
    <div className="m-3 flex items-center gap-3 rounded-lg border border-line bg-surface-raised p-3">
      <span aria-hidden className="grid size-9 flex-none place-items-center rounded-pill bg-gold font-bold text-on-gold">
        {name.slice(0, 1).toUpperCase()}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold text-ink">{name}</span>
        <span className="type-small truncate text-ink-muted">{user.email}</span>
      </span>
      <Link href="/dashboard" aria-label="Back to the app" title="Back to the app" className="grid size-9 flex-none place-items-center rounded-md text-ink-muted transition-colors duration-150 hover:bg-surface-raised-2 hover:text-ink">
        <House aria-hidden className="size-5" />
      </Link>
      <form action="/auth/logout" method="post">
        <button aria-label="Log out" title="Log out" className="grid size-9 place-items-center rounded-md text-ink-muted transition-colors duration-150 hover:bg-surface-raised-2 hover:text-ink">
          <LogOut aria-hidden className="size-5" />
        </button>
      </form>
    </div>
  );

  return (
    <div className="min-h-dvh bg-surface">
      {/* Desktop sidebar */}
      <aside data-theme="night" className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 flex-none items-center gap-2 px-5">
          <Logo href="/admin" className="h-7" />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3">
          <AdminSidebarNav badges={badges} />
        </div>
        {account}
      </aside>

      {/* Phone / tablet top bar */}
      <header data-theme="night" className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-4 lg:hidden">
        <Logo href="/admin" variant="mark" className="h-8" />
        <AdminDrawer badges={badges} header={<Logo href="/admin" className="h-6" />} footer={account} />
      </header>

      <div className="lg:pl-64">
        <main className="mx-auto w-full max-w-7xl px-4 py-5 md:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
