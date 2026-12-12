"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { LayoutDashboard, ListTodo, PackageCheck, CalendarDays, Users, Wallet, ShieldCheck, Clock, ArrowLeft, Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";

import NotificationBell, {
  type Notification,
} from "@/frontend/components/portal/NotificationBell";
import ThemeToggle from "@/frontend/components/portal/ThemeToggle";
import SignOutButton from "@/frontend/components/portal/SignOutButton";

type Props = {
  lang: string;
  projectId: string;
  projectName: string;
  name: string;
  avatarUrl?: string | null;
  isAdmin: boolean;
  canManage: boolean;
  notifications?: Notification[];
  showNotifications?: boolean;
  showDashboardLink?: boolean;
  children: ReactNode;
};

const sections = [
  {
    id: "overview",
    path: "",
    es: "Resumen",
    en: "Overview",
    icon: LayoutDashboard,
  },
  {
    id: "tasks",
    path: "tasks",
    es: "Tareas",
    en: "Tasks",
    icon: ListTodo,
  },
  {
    id: "deliveries",
    path: "deliveries",
    es: "Entregas",
    en: "Deliveries",
    icon: PackageCheck,
  },
  {
    id: "meetings",
    path: "meetings",
    es: "Reuniones",
    en: "Meetings",
    icon: CalendarDays,
  },
  {
    id: "members",
    path: "members",
    es: "Miembros",
    en: "Members",
    icon: Users,
  },
  {
    id: "payments",
    path: "payments",
    es: "Pagos",
    en: "Payments",
    icon: Wallet,
  },
  {
    id: "access",
    path: "access",
    es: "Acceso",
    en: "Access",
    icon: ShieldCheck,
  },
  {
    id: "hours",
    path: "hours",
    es: "Horas",
    en: "Hours",
    icon: Clock,
  },
];

type Section = (typeof sections)[number];

export default function ProjectShell({
  lang,
  projectId,
  projectName,
  name,
  avatarUrl,
  isAdmin,
  canManage,
  notifications = [],
  showNotifications = true,
  showDashboardLink = true,
  children,
}: Props) {
  const es = lang === "es";
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const basePath = `/${lang}/portal/projects/${projectId}`;
  const dashboardPath = `/${lang}/portal/${isAdmin ? "admin" : "client"}/dashboard`;
  const profilePath = `/${lang}/portal/profile`;

  const visibleSections = sections.filter((section) => {
    if (section.id === "access") return canManage;
    if (section.id === "hours") return isAdmin;
    return true;
  });

  const mobilePrimarySections = visibleSections.slice(0, 4);
  const mobileMoreSections = visibleSections.slice(4);

  const activeSection =
    visibleSections.find((section) => {
      const href = section.path
        ? `${basePath}/${section.path}`
        : basePath;

      if (section.id === "overview") {
        return pathname === href || pathname === `${href}/`;
      }

      return (
        pathname === href ||
        pathname.startsWith(`${href}/`)
      );
    }) ?? visibleSections[0];

  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "DS";

  const normalLinkClass =
    "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10";

  function NavigationLink({
    section,
    mobile = false,
  }: {
    section: Section;
    mobile?: boolean;
  }) {
    const active = activeSection.id === section.id;

    const href = section.path
      ? `${basePath}/${section.path}`
      : basePath;

    return (
      <Link
        href={href}
        prefetch={false}
        onClick={() => setMenuOpen(false)}
        aria-current={active ? "page" : undefined}
        title={es ? section.es : section.en}
        className={[
          "flex min-h-12 items-center gap-3 rounded-xl px-3",
          "text-sm font-medium transition-colors",
          mobile
            ? "flex-col justify-center gap-1 px-1 text-[10px]"
            : "",
          active
            ? "bg-blue-600 text-white"
            : normalLinkClass,
        ].join(" ")}
      >
        <span
          className="w-5 shrink-0 text-center text-lg leading-none"
          aria-hidden="true"
        >
          <section.icon size={20} />
        </span>

        <span className="truncate">
          {es ? section.es : section.en}
        </span>
      </Link>
    );
  }

  const signOut = <SignOutButton lang={lang} />;

  return (
    <div className="flex min-h-dvh min-w-0 bg-[#F3F5F7] text-[#171B24] dark:bg-[#0B1018] dark:text-[#F4F7FB]">
      {/* DESKTOP SIDEBAR - UNCHANGED */}
      <aside className="sticky top-0 hidden h-dvh w-[76px] shrink-0 flex-col overflow-y-auto overscroll-contain [scrollbar-width:thin] border-r border-slate-200 bg-white px-3 py-3 dark:border-white/10 dark:bg-[#151E2B] md:flex lg:w-[250px] lg:px-4">
        <div className="shrink-0">
          <Link
            href={showDashboardLink ? dashboardPath : basePath}
            className="flex h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-2 font-bold text-white lg:justify-start"
          >
            <span>D/S</span>
            <span className="hidden tracking-widest lg:inline">
              STUDIO
            </span>
          </Link>

          <div className="mt-3 hidden min-w-0 px-2 lg:block">
            <p className="truncate text-xs font-semibold">
              {projectName}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-widest text-slate-400">
              {es ? "Proyecto" : "Project"}
            </p>
          </div>
        </div>

        <nav
          aria-label={
            es
              ? "Navegación del proyecto"
              : "Project navigation"
          }
          className="mt-4 flex flex-1 shrink-0 flex-col gap-1 pb-2"
        >
          {visibleSections.map((section) => (
            <div
              key={section.id}
              className="flex flex-1 [&>a]:w-full [&>a]:justify-center lg:[&>a]:justify-start [&>a>span:last-child]:hidden lg:[&>a>span:last-child]:inline"
            >
              <NavigationLink section={section} />
            </div>
          ))}
        </nav>

        {showDashboardLink && (
        <div className="shrink-0 border-t border-slate-200 pt-3 dark:border-white/10">
          <Link
            href={dashboardPath}
            title={
              es
                ? "Volver al dashboard"
                : "Back to dashboard"
            }
            className={[
              "flex min-h-12 w-full items-center gap-3",
              "rounded-xl px-3 text-sm font-medium",
              "transition-colors",
              "justify-center lg:justify-start",
              normalLinkClass,
            ].join(" ")}
          >
            <span
              className="w-5 shrink-0 text-center text-lg leading-none"
              aria-hidden="true"
            >
              <ArrowLeft size={20} />
            </span>
            <span className="hidden truncate lg:inline">
              {es
                ? "Volver al dashboard"
                : "Back to dashboard"}
            </span>
          </Link>
        </div>

        )}

        <div className="mt-2 shrink-0 space-y-1 border-t border-slate-200 pt-2 dark:border-white/10">
          {showNotifications && (
            <div className="flex justify-center lg:justify-start">
              <NotificationBell
                lang={lang}
                notifications={notifications}
                projectId={projectId}
              />
            </div>
          )}

          <div className="flex items-center justify-center gap-2 lg:justify-start">
            <ThemeToggle lang={lang} />
            <span className="hidden text-sm lg:inline">
              {es ? "Apariencia" : "Appearance"}
            </span>
          </div>

          <Link href={profilePath} title={es ? "Mi perfil" : "My profile"} className="flex min-h-14 w-full items-center justify-center gap-3 rounded-xl px-2 hover:bg-slate-100 dark:hover:bg-white/10 lg:justify-start">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">{avatarUrl ? <img src={avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> : initials}</span>
            <span className="hidden min-w-0 lg:block"><span className="block truncate text-sm font-semibold">{name}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{es ? "Mi perfil" : "My profile"}</span></span>
          </Link>
          {signOut}
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="min-w-0 flex-1 pb-[calc(76px+env(safe-area-inset-bottom))] pt-16 md:pb-0 md:pt-0">
        {/* MOBILE HEADER */}
        <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-xl dark:border-white/10 dark:bg-[#151E2B]/95 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-lg bg-blue-600 px-2 py-2 text-xs font-bold text-white">
              D/S
            </span>

            <span className="truncate text-sm font-semibold">
              {projectName}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* BACK TO DASHBOARD VISIBLE */}
            {showDashboardLink && (
            <Link
              href={dashboardPath}
              title={
                es
                  ? "Volver al dashboard"
                  : "Back to dashboard"
              }
              aria-label={
                es
                  ? "Volver al dashboard"
                  : "Back to dashboard"
              }
              className="flex h-10 w-10 items-center justify-center rounded-xl text-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <ArrowLeft size={20} />
            </Link>

            )}

            {/* NOTIFICATIONS */}
            {showNotifications && (
              <NotificationBell
                lang={lang}
                notifications={notifications}
                projectId={projectId}
              />
            )}

            {/* APPEARANCE */}
            <ThemeToggle lang={lang} />

            {/* SIGN OUT VISIBLE */}
            <SignOutButton lang={lang} compact />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1700px] min-w-0 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                D/S Studio / {projectName}
              </p>

              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                {es
                  ? activeSection.es
                  : activeSection.en}
              </h1>
            </div>
          </div>

          {children}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav
        aria-label={
          es
            ? "Secciones del proyecto"
            : "Project sections"
        }
        className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(68px+env(safe-area-inset-bottom))] items-center justify-around border-t border-slate-200 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl dark:border-white/10 dark:bg-[#151E2B]/95 md:hidden"
      >
        {mobilePrimarySections.map((section) => (
          <div
            key={section.id}
            className="min-w-0 flex-1 px-0.5"
          >
            <NavigationLink
              section={section}
              mobile
            />
          </div>
        ))}

        {mobileMoreSections.length > 0 && (
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={
              es
                ? "Más secciones"
                : "More sections"
            }
            aria-expanded={menuOpen}
            className={[
              "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center rounded-xl text-[10px]",
              mobileMoreSections.some(
                (section) => section.id === activeSection.id,
              )
                ? "bg-blue-600 text-white"
                : "text-slate-600 dark:text-slate-300",
            ].join(" ")}
          >
            <span className="text-lg"><Menu size={20} /></span>
            {es ? "Más" : "More"}
          </button>
        )}
      </nav>

      {/* MOBILE MORE MENU - ONLY REMAINING SECTIONS */}
      {menuOpen && mobileMoreSections.length > 0 && (
        <div className="fixed inset-0 z-[90] flex items-end bg-black/60 md:hidden">
          <button
            type="button"
            aria-label={es ? "Cerrar" : "Close"}
            className="absolute inset-0"
            onClick={() => setMenuOpen(false)}
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              es
                ? "Más secciones del proyecto"
                : "More project sections"
            }
            className="relative max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(24px+env(safe-area-inset-bottom))] dark:bg-[#151E2B]"
          >
            <div className="mb-4 flex items-center justify-between">
              <strong>
                {es ? "Más secciones" : "More sections"}
              </strong>

              <button
                type="button"
                className="rounded-lg p-2"
                onClick={() => setMenuOpen(false)}
                aria-label={
                  es ? "Cerrar menú" : "Close menu"
                }
              >
                <X size={20} />
              </button>
            </div>

            <nav
              aria-label={
                es
                  ? "Secciones adicionales"
                  : "Additional sections"
              }
              className="grid grid-cols-2 gap-2"
            >
              <Link
                href={profilePath}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
              >
                <span className="rounded-full bg-blue-100 p-2 text-blue-600">{avatarUrl ? <img src={avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> : initials}</span><span className="min-w-0"><span className="block truncate">{name}</span><span className="block text-xs">{es ? "Mi perfil" : "My profile"}</span></span>
              </Link>

              {mobileMoreSections.map((section) => (
                <div key={section.id}>
                  <NavigationLink section={section} />
                </div>
              ))}
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
