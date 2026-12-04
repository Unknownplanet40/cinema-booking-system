"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CinemaRole } from "@/lib/roles";
import { useRole } from "./RoleProvider";
import { ThemeToggle } from "./ThemeToggle";
import {
  CalendarIcon,
  CloseIcon,
  CollapseIcon,
  DashboardIcon,
  FilmIcon,
  MarqueeMarkIcon,
  MenuIcon,
  PlayDemoIcon,
  ScreenIcon,
  TicketIcon,
} from "./icons";

type NavItem = {
  href: string;
  label: string;
  minRole?: CinemaRole;
  icon: (props: { className?: string }) => ReactNode;
};

type NavGroup = {
  heading: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "Box Office",
    items: [
      { href: "/", label: "Now Showing", icon: MarqueeMarkIcon },
      { href: "/bookings", label: "Bookings Desk", icon: TicketIcon },
    ],
  },
  {
    heading: "Operations",
    items: [
      { href: "/schedule", label: "Showtimes", minRole: "manager", icon: CalendarIcon },
      { href: "/movies", label: "Movies Catalog", minRole: "manager", icon: FilmIcon },
      { href: "/halls", label: "Halls & Screens", minRole: "manager", icon: ScreenIcon },
    ],
  },
  {
    heading: "Control & Demo",
    items: [
      { href: "/admin", label: "Admin Overview", minRole: "admin", icon: DashboardIcon },
      { href: "/demo", label: "Interactive Demo", icon: PlayDemoIcon },
    ],
  },
];

const ROLE_OPTIONS: { value: CinemaRole; label: string }[] = [
  { value: "cashier", label: "Cashier" },
  { value: "manager", label: "Manager" },
  { value: "admin", label: "Admin" },
];

function roleRank(role: CinemaRole): number {
  if (role === "admin") return 3;
  if (role === "manager") return 2;
  return 1;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { role, setRole } = useRole();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = mobileDrawerRef.current;
    if (!dialog) return;
    if (mobileOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  function isRouteActive(href: string): boolean {
    if (href === "/") {
      return pathname === "/" || pathname.startsWith("/book/");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function renderNavList(isCompact: boolean) {
    return (
      <nav aria-label="Primary navigation" className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            {!isCompact && (
              <p className="mb-1.5 px-3 text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                {group.heading}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active = isRouteActive(item.href);
                const locked = item.minRole ? roleRank(role) < roleRank(item.minRole) : false;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={isCompact ? item.label : undefined}
                      aria-label={isCompact ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex min-h-[44px] items-center gap-3 rounded-md px-3 text-sm transition-colors ${
                        active
                          ? "bg-[var(--accent-tint)] font-semibold text-[var(--text)]"
                          : "font-medium text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text)]"
                      }`}
                    >
                      {active && (
                        <span
                          className="absolute inset-y-2 left-0 w-1 rounded-r bg-[var(--accent)]"
                          aria-hidden="true"
                        />
                      )}
                      <Icon
                        className={`h-5 w-5 shrink-0 ${
                          active ? "text-[var(--accent)]" : "text-current"
                        }`}
                      />
                      {!isCompact && (
                        <span className="flex flex-1 items-center justify-between gap-2 truncate">
                          <span className="truncate">{item.label}</span>
                          {locked && (
                            <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                              {item.minRole}
                            </span>
                          )}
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

  return (
    <div className="flex min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:flex md:flex-col md:border-r md:border-[var(--border)] md:bg-[var(--surface)] transition-[width] duration-200 ${
          collapsed ? "md:w-[76px]" : "md:w-[256px]"
        }`}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-[var(--border)] px-3">
          {!collapsed && (
            <Link href="/" className="flex items-center gap-2.5 px-1 text-[var(--text)]">
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-text)]">
                <MarqueeMarkIcon className="h-5 w-5" />
              </span>
              <span className="font-display text-lg font-bold tracking-tight">
                MarqueeDesk
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text)]"
          >
            <CollapseIcon className="h-5 w-5" />
          </button>
        </div>

        {renderNavList(collapsed)}

        <div className="space-y-3 border-t border-[var(--border)] p-3">
          {!collapsed ? (
            <div>
              <label
                htmlFor="desktop-role-select"
                className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
              >
                Active Operator Role
              </label>
              <select
                id="desktop-role-select"
                value={role}
                onChange={(e) => setRole(e.target.value as CinemaRole)}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm font-medium text-[var(--text)]"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex justify-center">
              <span
                title={`Role: ${role}`}
                className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-1 font-mono-code text-xs uppercase text-[var(--accent)]"
              >
                {role.slice(0, 3)}
              </span>
            </div>
          )}
          <div className={collapsed ? "flex justify-center" : ""}>
            <ThemeToggle compact={collapsed} />
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 md:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm font-medium text-[var(--text)]"
            >
              <MenuIcon className="h-4 w-4" />
              <span>Menu</span>
            </button>
            <Link href="/" className="font-display text-base font-bold text-[var(--text)]">
              MarqueeDesk
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-1 font-mono-code text-xs uppercase text-[var(--accent)]">
              {role}
            </span>
            <ThemeToggle compact />
          </div>
        </header>

        {/* Mobile navigation drawer */}
        <dialog
          ref={mobileDrawerRef}
          className="drawer-dialog md:hidden"
          aria-labelledby="mobile-nav-title"
          onClose={() => setMobileOpen(false)}
          onCancel={(e) => {
            e.preventDefault();
            setMobileOpen(false);
          }}
          onPointerDown={(e) => {
            const dialog = mobileDrawerRef.current;
            if (!dialog) return;
            const rect = dialog.getBoundingClientRect();
            if (e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
              setMobileOpen(false);
            }
          }}
        >
          <div className="flex h-full flex-col">
            <div className="flex h-16 items-center justify-between border-b border-[var(--border)] px-4">
              <span id="mobile-nav-title" className="font-display text-lg font-bold">
                MarqueeDesk
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            {renderNavList(false)}
            <div className="space-y-3 border-t border-[var(--border)] p-4">
              <div>
                <label
                  htmlFor="mobile-role-select"
                  className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
                >
                  Active Operator Role
                </label>
                <select
                  id="mobile-role-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value as CinemaRole)}
                  className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm font-medium text-[var(--text)]"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <ThemeToggle />
            </div>
          </div>
        </dialog>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div key={pathname} className="view-enter mx-auto max-w-6xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
