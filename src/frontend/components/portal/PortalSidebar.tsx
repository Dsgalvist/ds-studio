"use client";

import type { Notification } from "./NotificationBell";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import NotificationBell from "@/frontend/components/portal/NotificationBell";
import ThemeToggle from "@/frontend/components/portal/ThemeToggle";
import SignOutButton from "./SignOutButton";

type Props = {
  lang: string;
  name: string;
  avatarUrl?: string | null;
  role: "admin" | "client";
  notifications?: Notification[];
  showNotifications?: boolean;
};

type NavItem = {
  label: string;
  icon: string;
  href: string;
  active: boolean;
};

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></>,
    home: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="M18 6 6 18M6 6l12 12" />,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3-3h-6" /></>,
    wallet: <><rect x="3" y="6" width="18" height="15" rx="2" /><path d="M3 10h18M7 6V4a1 1 0 0 1 1-1h10M16 15h2" /></>,
    tasks: <><path d="m4 7 2 2 4-4M13 7h7M4 17l2 2 4-4M13 17h7" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name] ?? paths.home}
    </svg>
  );
}

export default function PortalSidebar({
  lang,
  name,
  avatarUrl,
  role,
  notifications = [],
  showNotifications = true,
}: Props) {
  const es = lang === "es";
  const isAdmin = role === "admin";
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const base = `/${lang}/portal`;
  const dashboard = `${base}/${role}/dashboard`;
  const dashboardLink = isAdmin ? dashboard : `${dashboard}?select=1`;
  const isDashboard = pathname === dashboard;
  const isProjectPage = pathname.startsWith(`${base}/projects`);
  const profilePath = `${base}/profile`;

  // These links point to sections of the existing dashboard, not new pages.
  const navigation: NavItem[] = [
    { label: es ? "Inicio" : "Dashboard", icon: "home", href: dashboardLink, active: isDashboard },
    { label: es ? "Proyectos" : "Projects", icon: "folder", href: `${dashboardLink}#projects`, active: isProjectPage },
    ...(isAdmin ? [
      { label: es ? "Finanzas" : "Finances", icon: "wallet", href: `${dashboard}#finances`, active: false },
      { label: es ? "Reuniones y entregas" : "Meetings & deadlines", icon: "calendar", href: `${dashboard}#meetings`, active: false },
      { label: es ? "Tareas" : "Tasks", icon: "tasks", href: `${dashboard}#tasks`, active: false },
      { label: es ? "Horas de trabajo" : "Work hours", icon: "clock", href: `${dashboard}#hours`, active: false },
    ] : []),
  ];

  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "DS";
  const avatar = avatarUrl && failedAvatar !== avatarUrl ? (
    <img src={avatarUrl} alt="" className="h-full w-full rounded-full object-cover" onError={() => setFailedAvatar(avatarUrl)} />
  ) : initials;
  const secondary = "text-slate-600 hover:bg-slate-100 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white";
  const selected = "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400";

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [menuOpen]);

  const signOut = <SignOutButton lang={lang} />;

  // Keep the bottom bar compact. The full navigation is available in "More".
  const mobileNavigation = navigation.filter((item) => item.icon === "home" || item.icon === "folder");

  return (
    <>
      {/* Desktop and tablet: persistent sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[76px] shrink-0 flex-col overflow-y-auto overscroll-contain [scrollbar-width:thin] border-r border-slate-200 bg-white px-3 py-3 dark:border-white/10 dark:bg-[#151E2B] md:flex lg:w-[250px] lg:px-4">
        <Link href={dashboardLink} aria-label="D/S Studio" className="flex h-12 shrink-0 items-center justify-center gap-3 rounded-xl bg-blue-600 px-3 font-bold text-white lg:justify-start">
          <span className="text-sm">D/S</span>
          <span className="hidden text-sm tracking-[0.12em] lg:inline">STUDIO</span>
        </Link>

        {isAdmin && (
          <Link href={`${base}/projects/new`} title={es ? "Nuevo proyecto" : "New project"} className="mt-4 flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white transition hover:bg-blue-700">
            <Icon name="plus" />
            <span className="hidden lg:inline">{es ? "Nuevo proyecto" : "New project"}</span>
          </Link>
        )}

        <p className="mb-2 mt-4 hidden px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 lg:block">
          {es ? "Espacio de trabajo" : "Workspace"}
        </p>
        <nav aria-label={es ? "Navegación" : "Navigation"} className="mt-4 flex shrink-0 flex-col gap-2 lg:mt-0">
          {navigation.map((item) => (
            <Link key={item.href} href={item.href} title={item.label} aria-current={item.active ? "page" : undefined} className={`flex min-h-12 shrink-0 items-center justify-center gap-3 rounded-xl px-3 text-sm font-medium transition lg:justify-start ${item.active ? selected : secondary}`}>
              <span className="shrink-0"><Icon name={item.icon} /></span>
              <span className="hidden min-w-0 whitespace-nowrap lg:inline">{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="my-3 shrink-0 border-t border-slate-200 dark:border-white/10" />
        <p className="mb-3 hidden px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 lg:block">
          {es ? "Actividad y preferencias" : "Activity & preferences"}
        </p>
        <div className="shrink-0 space-y-2">
          {showNotifications && <div className="flex min-h-12 shrink-0 items-center justify-center lg:justify-start"><NotificationBell lang={lang} notifications={notifications} /></div>}
          <div className="flex min-h-12 shrink-0 items-center justify-center gap-3 lg:justify-start lg:px-3">
            <ThemeToggle lang={lang} />
            <span className="hidden text-sm text-slate-600 dark:text-slate-300 lg:inline">{es ? "Apariencia" : "Appearance"}</span>
          </div>
        </div>

        <div className="mt-auto shrink-0 border-t border-slate-200 pt-2 dark:border-white/10">
          <Link href={profilePath} title={es ? "Mi perfil" : "My profile"} className="mb-2 flex items-center justify-center gap-3 rounded-xl px-1 py-2 hover:bg-slate-100 dark:hover:bg-white/10 lg:justify-start">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">{avatar}</span>
            <span className="hidden min-w-0 flex-1 lg:block">
              <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{name}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{es ? "Mi perfil" : "My profile"}</span>
            </span>
          </Link>
          {signOut}
        </div>
      </aside>

      {/* Mobile header */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xl dark:border-white/10 dark:bg-[#151E2B]/95 md:hidden">
        <Link href={dashboardLink} className="flex min-w-0 items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">D/S</span>
          <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">Studio Portal</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          {showNotifications && <NotificationBell lang={lang} notifications={notifications} />}
          <ThemeToggle lang={lang} />
          <button type="button" onClick={() => setMenuOpen(true)} aria-label={es ? "Abrir cuenta" : "Open account"} className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">{avatar}</button>
        </div>
      </header>

      {/* Mobile bottom navigation */}
      <nav aria-label={es ? "Navegación móvil" : "Mobile navigation"} className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(68px+env(safe-area-inset-bottom))] items-center justify-around border-t border-slate-200 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl dark:border-white/10 dark:bg-[#151E2B]/95 md:hidden">
        {mobileNavigation.map((item) => (
          <Link key={item.href} href={item.href} className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg py-2 text-[10px] ${item.active ? "text-blue-600 dark:text-blue-400" : "text-slate-500 dark:text-slate-400"}`}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
        {isAdmin && (
          <Link href={`${base}/projects/new`} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg py-2 text-[10px] text-blue-600 dark:text-blue-400">
            <Icon name="plus" /><span>{es ? "Crear" : "Create"}</span>
          </Link>
        )}
        <button type="button" onClick={() => setMenuOpen(true)} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg py-2 text-[10px] text-slate-500 dark:text-slate-400">
          <Icon name="menu" /><span>{es ? "Más" : "More"}</span>
        </button>
      </nav>

      {/* Mobile account and complete navigation */}
      {menuOpen && (
        <div className="fixed inset-0 z-[90] flex items-end bg-black/50 md:hidden">
          <button type="button" aria-label={es ? "Cerrar menú" : "Close menu"} onClick={() => setMenuOpen(false)} className="absolute inset-0" />
          <div role="dialog" aria-modal="true" aria-label={es ? "Menú de cuenta" : "Account menu"} className="relative max-h-[85dvh] w-full overflow-y-auto rounded-t-[26px] bg-white p-5 pb-[calc(24px+env(safe-area-inset-bottom))] text-slate-900 shadow-2xl dark:bg-[#151E2B] dark:text-white">
            <div className="mb-5 flex items-center justify-between">
              <Link href={profilePath} onClick={() => setMenuOpen(false)} className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">{avatar}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{name}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{es ? "Mi perfil" : "My profile"}</span>
                </span>
              </Link>
              <button type="button" onClick={() => setMenuOpen(false)} aria-label={es ? "Cerrar" : "Close"} className="rounded-lg p-2"><Icon name="close" /></button>
            </div>

            <nav aria-label={es ? "Secciones del portal" : "Portal sections"} className="mb-4 space-y-1 border-b border-slate-200 pb-4 dark:border-white/10">
              {navigation.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className={`flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium ${item.active ? selected : secondary}`}>
                  <Icon name={item.icon} /><span>{item.label}</span>
                </Link>
              ))}
            </nav>

            <div className="mb-4 flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
              <ThemeToggle lang={lang} /><span className="text-sm">{es ? "Apariencia" : "Appearance"}</span>
            </div>
            <SignOutButton lang={lang} />
          </div>
        </div>
      )}
    </>
  );
}
