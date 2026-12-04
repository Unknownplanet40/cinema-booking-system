"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "./AuthProvider";
import { ThemeToggle } from "./ThemeToggle";
import { CinemaLogoIcon, CloseIcon, MenuIcon } from "./icons";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (mobileOpen && !dialog.open) dialog.showModal();
    else if (!mobileOpen && dialog.open) dialog.close();
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  async function handleLogout() {
    await logout();
    router.push("/");
    router.refresh();
  }

  const navItems: { href: string; label: string }[] = [
    { href: "/", label: "Movies" },
    ...(user ? [{ href: "/my-tickets", label: "My Tickets" }] : []),
    ...(user && user.role !== "customer" ? [{ href: "/staff", label: "Front Desk" }] : []),
    ...(user && (user.role === "manager" || user.role === "admin")
      ? [{ href: "/admin", label: "Admin" }]
      : []),
    ...(user?.role === "admin" ? [{ href: "/demo", label: "Demo" }] : []),
  ];

  function isActive(href: string) {
    if (href === "/") return pathname === "/" || pathname.startsWith("/movies/");
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm font-medium md:hidden"
          >
            <MenuIcon className="h-4 w-4" />
            <span>Menu</span>
          </button>

          <Link href="/" className="flex items-center gap-2.5 text-[var(--text)]">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--primary)] text-[var(--primary-text)]">
              <CinemaLogoIcon className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight">
              CineView
            </span>
          </Link>
        </div>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-[44px] items-center rounded-md px-3.5 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-[var(--primary-tint)] text-[var(--text)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <ThemeToggle compact />
          {user ? (
            <div className="hidden items-center gap-2 md:flex">
              <div className="rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs">
                <span className="font-semibold text-[var(--text)]">{user.name}</span>{" "}
                <span className="font-mono-code uppercase text-[var(--accent)]">
                  ({user.role})
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex min-h-[44px] items-center rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--border-strong)]"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex min-h-[44px] items-center rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 text-xs font-semibold text-[var(--text)]"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="hidden min-h-[44px] items-center rounded-md bg-[var(--primary)] px-3.5 text-xs font-semibold text-[var(--primary-text)] hover:bg-[var(--primary-hover)] sm:inline-flex"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      </div>

      <dialog
        ref={drawerRef}
        className="drawer-dialog md:hidden"
        aria-labelledby="mobile-drawer-title"
        onClose={() => setMobileOpen(false)}
        onCancel={(e) => {
          e.preventDefault();
          setMobileOpen(false);
        }}
        onPointerDown={(e) => {
          const d = drawerRef.current;
          if (!d) return;
          const r = d.getBoundingClientRect();
          if (e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
            setMobileOpen(false);
          }
        }}
      >
        <div className="flex h-full flex-col p-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <span id="mobile-drawer-title" className="font-display text-lg font-bold">
              CineView
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-elevated)]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          <nav aria-label="Mobile navigation" className="mt-4 flex-1 space-y-1">
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-[44px] items-center rounded-md px-3 text-sm font-semibold ${
                    active
                      ? "bg-[var(--primary-tint)] text-[var(--text)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-elevated)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            {user ? (
              <>
                <p className="text-xs font-semibold text-[var(--text)]">
                  {user.name}{" "}
                  <span className="font-mono-code uppercase text-[var(--accent)]">
                    ({user.role})
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] text-xs font-semibold"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] text-xs font-semibold"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[var(--primary)] text-xs font-semibold text-[var(--primary-text)]"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      </dialog>
    </header>
  );
}
