"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  Clapperboard,
  HelpCircle,
  Home,
  Loader2,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  UserCircle,
  WifiOff,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { cn } from "@/lib/utils";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

const SignedOutWelcome = dynamic(
  () => import("@/components/auth/SignedOutWelcome"),
  { loading: () => <div className="p-6 max-w-4xl mx-auto"><ScreenSkeleton /></div> }
);

const OnboardingFlow = dynamic(
  () => import("@/components/onboarding/OnboardingFlow"),
  { loading: () => <div className="p-6 max-w-xl mx-auto"><ScreenSkeleton /></div> }
);

export interface AppShellProps {
  pageTitle?: string;
  children: React.ReactNode;
}

export function AppShell({ pageTitle, children }: AppShellProps) {
  const { user, profile, authReady, isOffline, t, signOutUser, activeLongTask } =
    useApp();
  const pathname = usePathname();
  const router = useRouter();

  const [railExpanded, setRailExpanded] = React.useState(true);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  // Auth / Loading Gate
  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[var(--bg-canvas)] px-4 py-6 max-w-[1120px] mx-auto">
        <ScreenSkeleton />
      </div>
    );
  }

  if (!user) {
    return <SignedOutWelcome />;
  }

  if (profile && !profile.onboardingCompleted) {
    return <OnboardingFlow />;
  }

  const isHome = pathname === "/";
  const isNew = pathname === "/new";
  const isProfile = pathname.startsWith("/profile") || pathname.startsWith("/settings");

  const displayName = profile?.displayName || user.displayName || "Creator";
  const avatarUrl = profile?.photoURL || user.photoURL || "";
  const initials = displayName.slice(0, 2).toUpperCase();

  const resolvedTitle =
    pageTitle ||
    (isHome
      ? t.nav.home
      : isNew
      ? t.nav.newProject
      : isProfile
      ? t.nav.profile
      : t.appName);

  const navItems = [
    {
      href: "/",
      label: t.nav.home,
      active: isHome,
      icon: Home,
      isPrimaryAction: false,
    },
    {
      href: "/new",
      label: t.nav.newProject,
      active: isNew,
      icon: Plus,
      isPrimaryAction: true,
    },
    {
      href: "/profile",
      label: t.nav.profile,
      active: isProfile,
      icon: UserCircle,
      isPrimaryAction: false,
    },
  ];

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop / Tablet Fixed Left Navigation Rail */}
      <aside
        className={cn(
          "hidden md:flex fixed top-0 left-0 bottom-0 z-40 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-180 ease-out",
          railExpanded ? "w-[224px]" : "w-[76px]"
        )}
      >
        <div className="h-[64px] px-4 flex items-center justify-between border-b border-[var(--border-subtle)]">
          <Link
            href="/"
            className="focus-ring flex items-center gap-2.5 min-w-0 rounded-[8px] py-1"
          >
            <div className="w-8 h-8 rounded-[8px] bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shrink-0">
              <Clapperboard className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </div>
            {railExpanded && (
              <span className="text-[15px] font-semibold truncate">
                {t.appName}
              </span>
            )}
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 p-3 flex flex-col gap-1.5"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                title={!railExpanded ? item.label : undefined}
                className={cn(
                  "focus-ring relative min-h-[48px] rounded-[10px] flex items-center gap-3 px-3 transition-colors duration-120",
                  item.isPrimaryAction
                    ? item.active
                      ? "bg-[var(--accent)] text-[var(--accent-fg)] font-semibold"
                      : "bg-[var(--accent-tint)] text-[var(--text-primary)] border border-[var(--accent)]/40 hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] font-semibold"
                    : item.active
                    ? "bg-[var(--bg-raised)] text-[var(--text-primary)] font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/60 font-medium",
                  !railExpanded && "justify-center px-0"
                )}
              >
                {item.active && !item.isPrimaryAction && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[var(--accent)]"
                  />
                )}
                <Icon className="h-6 w-6 shrink-0" strokeWidth={1.75} />
                {railExpanded && (
                  <span className="text-[14px] leading-[1.45] truncate">
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setRailExpanded((v) => !v)}
            aria-label={
              railExpanded ? t.nav.collapseSidebar : t.nav.expandSidebar
            }
            className={cn(
              "focus-ring w-full min-h-[44px] rounded-[10px] flex items-center gap-3 px-3 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]",
              !railExpanded && "justify-center px-0"
            )}
          >
            {railExpanded ? (
              <>
                <PanelLeftClose className="h-5 w-5 shrink-0" strokeWidth={1.75} />
                <span className="text-[13px] truncate">
                  {t.nav.collapseSidebar}
                </span>
              </>
            ) : (
              <PanelLeftOpen className="h-5 w-5 shrink-0" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div
        className={cn(
          "min-h-dvh flex flex-col transition-[padding-left] duration-180 ease-out",
          railExpanded ? "md:pl-[224px]" : "md:pl-[76px]"
        )}
      >
        {/* Global Top Bar */}
        <header className="sticky top-0 z-30 h-[60px] md:h-[64px] border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 md:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden w-7 h-7 rounded-[7px] bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shrink-0">
              <Clapperboard className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <h1 className="text-[16px] md:text-[18px] font-semibold leading-[1.45] truncate">
              {resolvedTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isOffline && (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--status-warning)] pr-1"
              >
                <WifiOff className="h-4 w-4" strokeWidth={1.75} />
                <span className="hidden sm:inline">{t.common.offline}</span>
              </span>
            )}

            {/* Profile Avatar & Compact Quick Menu */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={t.topBar.quickMenuLabel}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="focus-ring min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-[10px] hover:bg-[var(--bg-raised)]"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-[9px] object-cover border border-[var(--border-subtle)]"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-[9px] bg-[var(--bg-raised)] border border-[var(--border-subtle)] flex items-center justify-center text-[13px] font-semibold text-[var(--text-primary)]">
                    {initials}
                  </span>
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label={t.topBar.quickMenuLabel}
                  className="absolute right-0 mt-1.5 w-60 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 z-50 shadow-sm"
                >
                  <div className="px-3 py-2 border-b border-[var(--border-subtle)] mb-1">
                    <p className="text-[14px] font-semibold truncate text-[var(--text-primary)]">
                      {displayName}
                    </p>
                    <p className="text-[12px] truncate text-[var(--text-secondary)]">
                      {profile?.email || user.email}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      router.push("/profile");
                    }}
                    className="focus-ring w-full min-h-[44px] px-3 rounded-[9px] flex items-center gap-2.5 text-[14px] text-left hover:bg-[var(--bg-raised)]"
                  >
                    <UserCircle className="h-[18px] w-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
                    <span>{t.topBar.myProfile}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      router.push("/settings");
                    }}
                    className="focus-ring w-full min-h-[44px] px-3 rounded-[9px] flex items-center gap-2.5 text-[14px] text-left hover:bg-[var(--bg-raised)]"
                  >
                    <Settings className="h-[18px] w-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
                    <span>{t.topBar.settings}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      router.push("/settings?section=about");
                    }}
                    className="focus-ring w-full min-h-[44px] px-3 rounded-[9px] flex items-center gap-2.5 text-[14px] text-left hover:bg-[var(--bg-raised)]"
                  >
                    <HelpCircle className="h-[18px] w-[18px] text-[var(--text-secondary)]" strokeWidth={1.75} />
                    <span>{t.topBar.helpAndSupport}</span>
                  </button>

                  <div className="my-1 border-t border-[var(--border-subtle)]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      void signOutUser();
                    }}
                    className="focus-ring w-full min-h-[44px] px-3 rounded-[9px] flex items-center gap-2.5 text-[14px] text-left text-[var(--status-error)] hover:bg-[var(--status-error-bg)]"
                  >
                    <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    <span>{t.topBar.signOut}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Page Content */}
        <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 md:px-6 lg:px-8 pt-5 pb-[96px] md:pb-10">
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {children}
          </motion.div>
        </main>
        {/* Persistent Long-Running Render Bar when navigated away from /new */}
        {activeLongTask && !isNew && (
          <div className="fixed bottom-[calc(78px+env(safe-area-inset-bottom))] md:bottom-5 right-4 z-30 max-w-[340px]">
            <Link
              href={activeLongTask.href}
              className="focus-ring flex items-center gap-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-sm hover:bg-[var(--bg-raised)]"
            >
              <Loader2
                className="h-4 w-4 animate-spin text-[var(--accent)] shrink-0"
                strokeWidth={2}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold truncate text-[var(--text-primary)]">
                  {activeLongTask.title}
                </p>
                <p className="text-[12px] truncate text-[var(--text-secondary)] tabular-nums">
                  {activeLongTask.stageLabel}
                  {typeof activeLongTask.percent === "number"
                    ? ` · ${activeLongTask.percent}%`
                    : ""}
                </p>
              </div>
            </Link>
          </div>
        )}
      </div>

      {/* Mobile Fixed Bottom Navigation (3 Destinations Only) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="h-[68px] grid grid-cols-3 items-center px-2">
          <Link
            href="/"
            aria-current={isHome ? "page" : undefined}
            className={cn(
              "focus-ring min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-[10px]",
              isHome
                ? "text-[var(--text-primary)] font-semibold"
                : "text-[var(--text-secondary)]"
            )}
          >
            <Home
              className={cn(
                "h-6 w-6",
                isHome && "text-[var(--accent)]"
              )}
              strokeWidth={1.75}
            />
            <span className="text-[11px] leading-[1.3] truncate max-w-[96px]">
              {t.nav.home}
            </span>
          </Link>

          <div className="flex items-center justify-center">
            <Link
              href="/new"
              aria-label={t.nav.newProject}
              aria-current={isNew ? "page" : undefined}
              className={cn(
                "focus-ring w-12 h-12 rounded-[12px] flex items-center justify-center transition-transform duration-100 active:scale-[0.96]",
                "bg-[var(--accent)] text-[var(--accent-fg)]"
              )}
            >
              <Plus className="h-6 w-6" strokeWidth={2} />
            </Link>
          </div>

          <Link
            href="/profile"
            aria-current={isProfile ? "page" : undefined}
            className={cn(
              "focus-ring min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-[10px]",
              isProfile
                ? "text-[var(--text-primary)] font-semibold"
                : "text-[var(--text-secondary)]"
            )}
          >
            <UserCircle
              className={cn(
                "h-6 w-6",
                isProfile && "text-[var(--accent)]"
              )}
              strokeWidth={1.75}
            />
            <span className="text-[11px] leading-[1.3] truncate max-w-[96px]">
              {t.nav.profile}
            </span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
