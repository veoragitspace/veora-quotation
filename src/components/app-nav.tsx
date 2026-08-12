"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { logoutAction } from "@/server/actions/auth";
import { HScroll } from "./hscroll";
import { cx } from "./styles";

const TABS = [
  { href: "/", label: "Dashboard", exact: true },
  { href: "/quotes", label: "Quotations" },
  { href: "/rates", label: "Rates" },
  { href: "/expenses", label: "Expenses" },
  { href: "/clients", label: "Clients" },
  { href: "/settings", label: "Settings" },
];

export function AppNav({
  companyName,
  userEmail,
  draftCount,
}: {
  companyName: string;
  userEmail: string;
  draftCount: number;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 pt-3">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              Costing &amp; Quotation
            </div>
            <h1 className="display truncate text-[21px] font-bold leading-tight text-slate-900">
              {companyName || "Veora Quotation"}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-2 pb-0.5">
            <span className="hidden max-w-[180px] truncate text-[11px] text-slate-400 sm:block">
              {userEmail}
            </span>
            <button
              type="button"
              onClick={async () => {
                await logoutAction();
                router.replace("/login");
                router.refresh();
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </div>

        <HScroll className="-mx-1 mt-1.5" fadeFrom="from-white">
          <nav className="flex w-max" aria-label="Main">
            {TABS.map((t) => {
            const active = isActive(t.href, t.exact);
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-sm font-medium tracking-tight transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
                  active ? "text-slate-900" : "text-slate-500 hover:text-slate-800",
                )}
              >
                {t.label}
                {t.href === "/quotes" && draftCount > 0 && (
                  <span className="tnum rounded-full bg-accent px-1.5 text-[10px] font-bold text-white">
                    {draftCount}
                  </span>
                )}
                {active && (
                  <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-accent" />
                )}
              </Link>
              );
            })}
          </nav>
        </HScroll>
      </div>
    </header>
  );
}
