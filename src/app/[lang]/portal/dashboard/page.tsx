import Link from "next/link";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import PortalShell from "@/frontend/components/portal/PortalShell";
import ThemeToggle from "@/frontend/components/portal/ThemeToggle";

import { createClient } from "@/backend/supabase/server";
import { logout } from "@/backend/auth/actions";
import { isLocale } from "@/shared/i18n/config";

import type { Database } from "@/shared/types/database.types";

import {
  Layers,
  FolderKanban,
  Clock,
  CheckCircle2,
  CalendarDays,
  Wallet,
  TrendingUp,
  Receipt,
  ArrowRight,
  PackageCheck,
  ListTodo,
  AlertCircle,
  Bell,

  Timer,
} from "lucide-react";

type CompanyLogoRow = { id: string; logo_url: string | null };

async function getCompanyLogoUrls(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companies: readonly CompanyLogoRow[],
): Promise<Map<string, string | null>> {
  const entries = await Promise.all(companies.map(async (company) => {
    const path = company.logo_url;
    if (!path) return [company.id, null] as const;
    const parts = path.split("/");
    if (parts.length !== 2 || parts[0] !== company.id ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/.test(parts[1])) {
      return [company.id, null] as const;
    }
    try {
      const result = await supabase.storage.from("ds-company-logos").createSignedUrl(path, 300);
      return [company.id, result.error ? null : result.data?.signedUrl ?? null] as const;
    } catch {
      return [company.id, null] as const;
    }
  }));
  return new Map(entries);
}

export const instant = false;

type Props = {
  params: Promise<{ lang: string }>;
};

type ProjectStatus =
  Database["public"]["Enums"]["project_status"];

type TaskStatus =
  Database["public"]["Enums"]["task_status"];

type TaskPriority =
  Database["public"]["Enums"]["task_priority"];

const STATUS: Record<
  ProjectStatus,
  {
    en: string;
    es: string;
    badge: string;
  }
> = {
  lead: {
    en: "Lead",
    es: "Prospecto",
    badge:
      "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  },
  pending: {
    en: "Pending",
    es: "Pendiente",
    badge:
      "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
  active: {
    en: "Active",
    es: "Activo",
    badge:
      "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  },
  on_hold: {
    en: "On hold",
    es: "En pausa",
    badge:
      "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  },
  completed: {
    en: "Completed",
    es: "Completado",
    badge:
      "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300",
  },
  cancelled: {
    en: "Cancelled",
    es: "Cancelado",
    badge:
      "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
  },
};

const TASK_STATUS: Record<TaskStatus, [string, string]> = {
  todo: ["Por hacer", "To do"],
  in_progress: ["En progreso", "In progress"],
  blocked: ["Bloqueada", "Blocked"],
  done: ["Completada", "Completed"],
};

const PRIORITY: Record<TaskPriority, [string, string]> = {
  low: ["Baja", "Low"],
  medium: ["Media", "Medium"],
  high: ["Alta", "High"],
  urgent: ["Urgente", "Urgent"],
};

const PRIORITY_ORDER: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function formatMoney(
  amount: number,
  currency: string,
  lang: string,
) {
  return new Intl.NumberFormat(
    lang === "es" ? "es-CO" : "en-CA",
    {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    },
  ).format(amount);
}

function formatDate(
  value: string | null,
  lang: string,
) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(
    lang === "es" ? "es-CO" : "en-CA",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/Edmonton",
      timeZoneName: "short",
    },
  ).format(date);
}

function formatHours(
  seconds: number,
  lang: string,
) {
  return new Intl.NumberFormat(
    lang === "es" ? "es-CO" : "en-CA",
    {
      maximumFractionDigits: 2,
    },
  ).format(seconds / 3600);
}

function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[22px] border border-[#E4E7EB] bg-white shadow-[0_2px_12px_rgba(15,23,42,0.025)] dark:border-white/10 dark:bg-[#151E2B] ${className}`}
    >
      {children}
    </div>
  );
}

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div>
      <h2 className="text-xl font-semibold tracking-tight">
        {title}
      </h2>

      <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
        {description}
      </p>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  tone = "blue",
  note,
}: {
  label: string;
  value: string | number;
  icon: ReactNode;
  tone?: "blue" | "green" | "amber" | "red" | "violet";
  note?: string;
}) {
  const colors = {
    blue: "bg-blue-50 text-blue-600 dark:bg-blue-500/15",
    green: "bg-green-50 text-green-600 dark:bg-green-500/15",
    amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15",
    red: "bg-red-50 text-red-600 dark:bg-red-500/15",
    violet: "bg-violet-50 text-violet-600 dark:bg-violet-500/15",
  };

  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${colors[tone]}`}
      >
        {icon}
      </div>

      <p className="mt-4 break-words text-2xl font-semibold tracking-[-0.04em] sm:text-3xl">
        {value}
      </p>

      <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
        {label}
      </p>

      {note && (
        <p className="mt-2 text-xs text-slate-400">
          {note}
        </p>
      )}
    </Card>
  );
}

function EmptyState({
  message,
}: {
  message: string;
}) {
  return (
    <div className="px-5 py-12 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-white/5">
        <Layers size={22} />
      </div>

      <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
        {message}
      </p>
    </div>
  );
}

function ErrorState({
  message,
}: {
  message: string;
}) {
  return (
    <Card className="flex items-center gap-3 p-6 text-sm text-red-600 dark:text-red-400">
      <AlertCircle size={20} className="shrink-0" />
      {message}
    </Card>
  );
}

function AccessScreen({
  lang,
}: {
  lang: string;
}) {
  const es = lang === "es";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F3F5F7] p-6 dark:bg-[#0B1018]">
      <Card className="w-full max-w-md p-9 text-center">
        <div className="mb-4 flex justify-end">
          <ThemeToggle lang={lang} />
        </div>

        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 font-bold text-white">
          D/S
        </div>

        <h1 className="text-2xl font-semibold">
          {es ? "Acceso no disponible" : "Access unavailable"}
        </h1>

        <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
          {es
            ? "No pudimos verificar los permisos de tu cuenta."
            : "We could not verify your account permissions."}
        </p>

        <form action={logout} className="mt-7">
          <input
            type="hidden"
            name="locale"
            value={lang}
          />

          <button
            type="submit"
            className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {es ? "Cerrar sesión" : "Sign out"}
          </button>
        </form>
      </Card>
    </main>
  );
}

export default async function AdminDashboard({
  params,
}: Props) {
  await connection();

  const { lang } = await params;

  if (!isLocale(lang)) {
    redirect("/en/portal/login");
  }

  const es = lang === "es";
  const supabase = await createClient();

  // ========================================
  // 1. AUTHENTICATION AND AUTHORIZATION
  // ========================================

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect(`/${lang}/portal/login`);
  }

  const [
    verificationResult,
    roleResult,
  ] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),
    supabase.rpc("ds_current_role"),
  ]);

  if (
    verificationResult.error ||
    verificationResult.data !== true ||
    roleResult.error
  ) {
    return <AccessScreen lang={lang} />;
  }

  if (roleResult.data === "client") {
    redirect(`/${lang}/portal/client/dashboard`);
  }

  if (roleResult.data !== "admin") {
    return <AccessScreen lang={lang} />;
  }

  const profileResult = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", user.id)
    .single();

  if (profileResult.error || !profileResult.data) {
    return <AccessScreen lang={lang} />;
  }

  const profile = profileResult.data;

  const firstName =
    profile.full_name?.trim().split(/\s+/)[0] || "";

  // ========================================
  // 2. DASHBOARD DATA
  // ========================================

  const [
    projectsResult,
    companiesResult,
    financeResult,
    meetingsResult,
    deliveriesResult,
    tasksResult,
    notificationsResult,
    timerResult,
  ] = await Promise.all([
    supabase
      .from("projects")
      .select(
        "id, company_id, name, description, service_type, currency, status, created_at",
      )
      .order("created_at", { ascending: false }),

    supabase
      .from("companies")
      .select("id, name, logo_url"),

    supabase.rpc("ds_get_my_finance_summary"),

    supabase.rpc("ds_get_my_meetings"),

    supabase.rpc("ds_get_my_deliveries"),

    supabase
      .from("tasks")
      .select(
        "id, project_id, title, status, priority, assigned_to, created_at",
      ),

    supabase.rpc("ds_get_my_notifications", {
      p_limit: 10,
      p_unread_only: false,
    }),

    supabase.rpc("ds_get_active_timer"),
  ]);

  const projects = projectsResult.data ?? [];
  const companies = companiesResult.data ?? [];
  const finances = financeResult.data ?? [];
  const meetings = meetingsResult.data ?? [];
  const deliveries = deliveriesResult.data ?? [];
  const tasks = tasksResult.data ?? [];
  const notifications = notificationsResult.data ?? [];
  const activeTimers = timerResult.data ?? [];

  const projectNames = new Map(
    projects.map((project) => [
      project.id,
      project.name,
    ]),
  );

  const companyNames = new Map(
    companies.map((company) => [
      company.id,
      company.name,
    ]),
  );

  const companyLogoUrls = await getCompanyLogoUrls(
    supabase,
    companies.filter((company) => projects.some((project) => project.company_id === company.id)),
  );

  // ========================================
  // 3. PROJECT STATISTICS
  // ========================================

  const totalProjects = projects.length;

  const activeProjects = projects.filter(
    (project) => project.status === "active",
  ).length;

  const pendingProjects = projects.filter(
    (project) => project.status === "pending",
  ).length;

  const completedProjects = projects.filter(
    (project) => project.status === "completed",
  ).length;

  const otherProjects =
    totalProjects -
    activeProjects -
    pendingProjects -
    completedProjects;

  const activePercentage =
    totalProjects > 0
      ? (activeProjects / totalProjects) * 100
      : 0;

  const pendingPercentage =
    totalProjects > 0
      ? ((activeProjects + pendingProjects) /
          totalProjects) *
        100
      : 0;

  const completedPercentage =
    totalProjects > 0
      ? ((activeProjects +
          pendingProjects +
          completedProjects) /
          totalProjects) *
        100
      : 0;

  // ========================================
  // 4. MEETINGS AND APPROVALS
  // ========================================

  const now = Date.now();

  const openMeetings = meetings.filter(
    (meeting) =>
      meeting.status === "pending" ||
      meeting.status === "confirmed",
  );

  const upcomingMeetings = openMeetings
    .filter(
      (meeting) =>
        new Date(meeting.scheduled_at).getTime() >= now,
    )
    .sort(
      (a, b) =>
        new Date(a.scheduled_at).getTime() -
        new Date(b.scheduled_at).getTime(),
    );

  const confirmedMeetings = openMeetings.filter(
    (meeting) => meeting.status === "confirmed",
  ).length;

  const pendingMeetings = openMeetings.filter(
    (meeting) => meeting.status === "pending",
  ).length;

  const changeResults = await Promise.all(
    openMeetings
      .filter((meeting) => Boolean(meeting.pending_change_id))
      .map(async (meeting) => {
        const result = await supabase.rpc(
          "ds_get_meeting_change_requests",
          {
            p_meeting_id: meeting.meeting_id,
            p_status: "pending",
          },
        );

        return {
          meetingId: meeting.meeting_id,
          requests: result.data ?? [],
          error: result.error,
        };
      }),
  );

  const changesError = changeResults.some(
    (result) => Boolean(result.error),
  );

  const pendingChanges = changeResults.flatMap(
    (result) => result.requests,
  );

  const changeByMeeting = new Map(
    pendingChanges.map((request) => [
      request.meeting_id,
      request,
    ]),
  );

  const studioApprovals =
    openMeetings.filter(
      (meeting) =>
        meeting.status === "pending" &&
        meeting.creator_role === "client",
    ).length +
    pendingChanges.filter(
      (request) => request.requester_role === "client",
    ).length;

  // ========================================
  // 5. DELIVERIES
  // ========================================

  const remainingDeliveries = deliveries.filter(
    (delivery) =>
      delivery.status === "pending" ||
      delivery.status === "scheduled",
  );

  const upcomingDeliveries = remainingDeliveries
    .filter(
      (delivery) =>
        Boolean(delivery.scheduled_at) &&
        new Date(delivery.scheduled_at).getTime() >= now,
    )
    .sort(
      (a, b) =>
        new Date(a.scheduled_at).getTime() -
        new Date(b.scheduled_at).getTime(),
    );

  const overdueDeliveries = remainingDeliveries.filter(
    (delivery) => delivery.is_overdue,
  );

  const deliveredCount = deliveries.filter(
    (delivery) => delivery.status === "delivered",
  ).length;

  // ========================================
  // 6. TASKS
  // ========================================

  const taskCounts = {
    todo: tasks.filter(
      (task) => task.status === "todo",
    ).length,

    inProgress: tasks.filter(
      (task) => task.status === "in_progress",
    ).length,

    blocked: tasks.filter(
      (task) => task.status === "blocked",
    ).length,

    done: tasks.filter(
      (task) => task.status === "done",
    ).length,
  };

  const priorityTasks = tasks
    .filter((task) => task.status !== "done")
    .sort((a, b) => {
      const priorityDifference =
        PRIORITY_ORDER[a.priority] -
        PRIORITY_ORDER[b.priority];

      if (priorityDifference !== 0) {
        return priorityDifference;
      }

      const blockedDifference =
        Number(b.status === "blocked") -
        Number(a.status === "blocked");

      if (blockedDifference !== 0) {
        return blockedDifference;
      }

      return a.created_at.localeCompare(b.created_at);
    })
    .slice(0, 6);

  // ========================================
  // 7. TIME TRACKING
  // ========================================

  const timeResults = await Promise.all(
    projects.map(async (project) => {
      const result = await supabase.rpc(
        "ds_get_project_time_entries",
        {
          p_project_id: project.id,
        },
      );

      return {
        projectId: project.id,
        entries: result.data ?? [],
        error: result.error,
      };
    }),
  );

  const timeError =
    Boolean(projectsResult.error) ||
    timeResults.some(
      (result) => Boolean(result.error),
    );

  const timeEntries = timeResults.flatMap(
    (result) => result.entries,
  );

  const registeredSeconds = timeEntries.reduce(
    (total, entry) =>
      total + Number(entry.duration_seconds),
    0,
  );

  const memberHours = new Map<
    string,
    {
      name: string;
      seconds: number;
    }
  >();

  for (const entry of timeEntries) {
    const current = memberHours.get(entry.user_id) ?? {
      name: entry.full_name || "—",
      seconds: 0,
    };

    current.seconds += Number(entry.duration_seconds);

    memberHours.set(entry.user_id, current);
  }

  const memberTime = [...memberHours.entries()]
    .map(([id, value]) => ({
      id,
      ...value,
    }))
    .sort((a, b) => b.seconds - a.seconds);

  const runningTimer = activeTimers.find(
    (timer) => timer.status === "running",
  );

  const pausedTimer = activeTimers.find(
    (timer) => timer.status === "paused",
  );

  const currentTimer = runningTimer ?? pausedTimer;

  // ========================================
  // 8. RENDER
  // ========================================

  return (
    <PortalShell
      lang={lang}
      name={profile.full_name || user.email || "Admin"}
      role="admin"
      notifications={[]}
      showNotifications={true}
    >
      <main className="min-w-0 overflow-x-clip">

        {/* WELCOME */}

        <header className="border-b border-[#E4E7EB] bg-white px-5 py-5 dark:border-white/10 dark:bg-[#151E2B] sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-blue-600">
                D/S Studio · Portal
              </p>

              <h1 className="mt-1 text-2xl font-semibold tracking-[-0.04em] sm:text-[30px]">
                {es
                  ? `¡Qué gusto verte de nuevo${firstName ? `, ${firstName}` : ""}!`
                  : `Great to see you again${firstName ? `, ${firstName}` : ""}!`}
              </h1>

              <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                {es
                  ? "Centro de control del estudio"
                  : "Studio management overview"}
              </p>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full min-w-0 max-w-[1650px] space-y-8 p-3 sm:p-5 lg:p-8">

          {/* ================================= */}
          {/* PROJECTS                          */}
          {/* ================================= */}

          <section
            id="projects"
            className="scroll-mt-6 space-y-5"
          >
            <SectionHeading
              title={
                es ? "Estado de proyectos" : "Project status"
              }
              description={
                es
                  ? "Resumen de los proyectos a los que tienes acceso."
                  : "Overview of the projects you have access to."
              }
            />

            {projectsResult.error ? (
              <ErrorState
                message={
                  es
                    ? "No fue posible cargar los proyectos."
                    : "Unable to load projects."
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <StatCard
                    label={es ? "Total de proyectos" : "Total projects"}
                    value={totalProjects}
                    icon={<Layers size={20} />}
                  />

                  <StatCard
                    label={es ? "Activos" : "Active"}
                    value={activeProjects}
                    icon={<FolderKanban size={20} />}
                  />

                  <StatCard
                    label={es ? "Pendientes" : "Pending"}
                    value={pendingProjects}
                    icon={<Clock size={20} />}
                    tone="amber"
                  />

                  <StatCard
                    label={es ? "Completados" : "Completed"}
                    value={completedProjects}
                    icon={<CheckCircle2 size={20} />}
                    tone="green"
                  />
                </div>

                <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(260px,330px)_minmax(0,1fr)]">

                  <Card className="overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-100 p-6 dark:border-white/10">
                      <h2 className="text-lg font-semibold">
                        {es ? "Proyectos" : "Projects"}
                      </h2>

                      <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-600 dark:bg-blue-500/15">
                        {totalProjects}
                      </span>
                    </div>

                    <div className="max-h-[600px] overflow-y-auto p-3">
                      {projects.length === 0 ? (
                        <EmptyState
                          message={
                            es
                              ? "Todavía no tienes proyectos asignados."
                              : "You have no assigned projects yet."
                          }
                        />
                      ) : (
                        projects.map((project) => {
                          const status = STATUS[project.status];
                          const companyName = companyNames.get(project.company_id) ?? (es ? "Empresa" : "Company");

                          return (
                            <Link
                              key={project.id}
                              href={`/${lang}/portal/projects/${project.id}`}
                              className="group flex items-start gap-3 rounded-xl px-3 py-4 transition hover:bg-slate-50 dark:hover:bg-white/5"
                            >
                              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-50 font-semibold text-blue-600 dark:bg-blue-500/15">
                                {companyLogoUrls.get(project.company_id) ? (
                                  <img src={companyLogoUrls.get(project.company_id)!} alt={companyName} className="block h-full w-full object-contain bg-white p-1" />
                                ) : (
                                  companyName.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join("").toUpperCase()
                                )}
                              </span>

                              <div className="min-w-0 flex-1">
                                <p className="flex min-w-0 items-center gap-1 text-sm font-semibold" title={`${companyName} · ${project.currency}`}>
                                  <span className="min-w-0 truncate">{companyName}</span>
                                  <span className="shrink-0">· {project.currency}</span>
                                </p>
                                <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400" title={project.service_type}>
                                  {project.service_type}
                                </p>

                                <span
                                  className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${status.badge}`}
                                >
                                  {es ? status.es : status.en}
                                </span>
                              </div>

                              <ArrowRight
                                size={17}
                                className="mt-3 text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-600"
                              />
                            </Link>
                          );
                        })
                      )}
                    </div>
                  </Card>

                  <Card className="p-5 sm:p-7">
                    <SectionHeading
                      title={
                        es
                          ? "Resumen de proyectos"
                          : "Project overview"
                      }
                      description={
                        es
                          ? "Distribución operativa"
                          : "Operational distribution"
                      }
                    />

                    <div className="mt-7 grid items-center gap-7 sm:grid-cols-[220px_minmax(0,1fr)]">
                      <div className="flex justify-center">
                        <div
                          role="img"
                          aria-label={`${totalProjects} ${es ? "proyectos" : "projects"}`}
                          className="relative flex h-[200px] w-[200px] items-center justify-center rounded-full"
                          style={{
                            background:
                              totalProjects > 0
                                ? `conic-gradient(
                                    #2563EB 0% ${activePercentage}%,
                                    #F59E0B ${activePercentage}% ${pendingPercentage}%,
                                    #16A34A ${pendingPercentage}% ${completedPercentage}%,
                                    #CBD5E1 ${completedPercentage}% 100%
                                  )`
                                : "#E8EDF3",
                          }}
                        >
                          <div className="flex h-[70%] w-[70%] flex-col items-center justify-center rounded-full bg-white dark:bg-[#151E2B]">
                            <span className="text-4xl font-semibold tracking-tight">
                              {totalProjects}
                            </span>

                            <span className="text-xs text-slate-400">
                              {es ? "Proyectos" : "Projects"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-5">
                        {[
                          {
                            label: es ? "Activos" : "Active",
                            count: activeProjects,
                            color: "#2563EB",
                          },
                          {
                            label: es ? "Pendientes" : "Pending",
                            count: pendingProjects,
                            color: "#F59E0B",
                          },
                          {
                            label: es ? "Completados" : "Completed",
                            count: completedProjects,
                            color: "#16A34A",
                          },
                          {
                            label: es ? "Otros estados" : "Other statuses",
                            count: otherProjects,
                            color: "#CBD5E1",
                          },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className="h-3 w-3 rounded-full"
                                style={{
                                  backgroundColor: item.color,
                                }}
                              />

                              <span className="text-sm text-slate-500 dark:text-slate-300">
                                {item.label}
                              </span>
                            </div>

                            <span className="text-sm font-semibold">
                              {item.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                </div>
              </>
            )}
          </section>

          {/* ================================= */}
          {/* FINANCE                           */}
          {/* ================================= */}

          <section
            id="finances"
            className="scroll-mt-6 space-y-5"
          >
            <SectionHeading
              title={
                es ? "Resumen financiero" : "Financial overview"
              }
              description={
                es
                  ? "Presupuestos acordados, servicios adicionales y pagos registrados."
                  : "Agreed budgets, additional services and recorded payments."
              }
            />

            {financeResult.error ? (
              <ErrorState
                message={
                  es
                    ? "No fue posible cargar las finanzas."
                    : "Unable to load financial data."
                }
              />
            ) : finances.length === 0 ? (
              <Card>
                <EmptyState
                  message={
                    es
                      ? "Todavía no hay información financiera."
                      : "No financial information yet."
                  }
                />
              </Card>
            ) : (
              finances.map((summary) => {
                const money = (amount: number) =>
                  formatMoney(
                    amount,
                    summary.currency,
                    lang,
                  );

                const percentage =
                  summary.collection_percentage;

                const progress =
                  percentage == null
                    ? 0
                    : Math.min(
                        100,
                        Math.max(0, Number(percentage)),
                      );

                return (
                  <div
                    key={summary.currency}
                    className="space-y-4"
                  >
                    <div className="flex items-center gap-3">
                      <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold tracking-wider text-blue-600 dark:bg-blue-500/15">
                        {summary.currency}
                      </span>

                      <span className="text-xs text-slate-400">
                        {es ? "Resumen por moneda" : "Currency summary"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                      <StatCard
                        label={es ? "Valor acordado" : "Agreed amount"}
                        value={money(summary.agreed_amount)}
                        icon={<Receipt size={20} />}
                        note={
                          es
                            ? "Servicios iniciales y adicionales"
                            : "Initial and additional services"
                        }
                      />

                      <StatCard
                        label={es ? "Dinero recibido" : "Money received"}
                        value={money(summary.received_amount)}
                        icon={<Wallet size={20} />}
                        tone="green"
                      />

                      <StatCard
                        label={es ? "Por cobrar" : "Outstanding"}
                        value={money(summary.outstanding_amount)}
                        icon={<Clock size={20} />}
                        tone="amber"
                      />

                      <StatCard
                        label={es ? "Porcentaje cobrado" : "Collection rate"}
                        value={
                          percentage == null
                            ? "—"
                            : `${Number(percentage).toFixed(1)}%`
                        }
                        icon={<TrendingUp size={20} />}
                      />
                    </div>

                    <Card className="p-5 sm:p-6">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold">
                          {es ? "Estado de cobros" : "Collection progress"}
                        </h3>

                        <span className="text-sm font-semibold text-blue-600">
                          {percentage == null
                            ? "—"
                            : `${Number(percentage).toFixed(1)}%`}
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-label={
                          es ? "Estado de cobros" : "Collection progress"
                        }
                        aria-valuenow={progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
                      >
                        <div
                          className="h-full rounded-full bg-green-600 transition-all"
                          style={{
                            width: `${progress}%`,
                          }}
                        />
                      </div>

                      <div className="mt-5 grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
                        <div>
                          <p className="text-xs text-slate-500">
                            {es ? "Presupuesto inicial" : "Initial budget"}
                          </p>

                          <p className="mt-1 font-semibold">
                            {money(summary.initial_amount)}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            {es ? "Servicios adicionales" : "Additional services"}
                          </p>

                          <p className="mt-1 font-semibold">
                            {money(summary.additional_amount)}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            {es ? "Saldo neto" : "Net balance"}
                          </p>

                          <p className="mt-1 font-semibold">
                            {money(summary.net_balance)}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            {es ? "Saldo a favor" : "Credit balance"}
                          </p>

                          <p className="mt-1 font-semibold text-green-600">
                            {money(summary.credit_amount)}
                          </p>
                        </div>
                      </div>
                    </Card>
                  </div>
                );
              })
            )}
          </section>

          {/* ================================= */}
          {/* MEETINGS                          */}
          {/* ================================= */}

          <section
            id="meetings"
            className="scroll-mt-6 space-y-5"
          >
            <SectionHeading
              title={
                es ? "Reuniones y entregas" : "Meetings and deliveries"
              }
              description={
                es
                  ? "Agenda, aprobaciones y próximas fechas importantes."
                  : "Agenda, approvals and upcoming important dates."
              }
            />

            {meetingsResult.error ? (
              <ErrorState
                message={
                  es
                    ? "No fue posible cargar las reuniones."
                    : "Unable to load meetings."
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <StatCard
                    label={es ? "Próximas reuniones" : "Upcoming meetings"}
                    value={upcomingMeetings.length}
                    icon={<CalendarDays size={20} />}
                  />

                  <StatCard
                    label={es ? "Por aprobar (estudio)" : "Studio approvals"}
                    value={changesError ? "—" : studioApprovals}
                    icon={<Clock size={20} />}
                    tone="amber"
                  />

                  <StatCard
                    label={es ? "Confirmadas" : "Confirmed"}
                    value={confirmedMeetings}
                    icon={<CheckCircle2 size={20} />}
                    tone="green"
                  />

                  <StatCard
                    label={es ? "Pendientes" : "Pending"}
                    value={pendingMeetings}
                    icon={<Layers size={20} />}
                    tone="violet"
                  />
                </div>

                <Card className="overflow-hidden">
                  <div className="border-b border-slate-100 p-6 dark:border-white/10">
                    <h3 className="text-lg font-semibold">
                      {es ? "Agenda de reuniones" : "Meeting agenda"}
                    </h3>
                  </div>

                  {upcomingMeetings.length === 0 ? (
                    <EmptyState
                      message={
                        es
                          ? "No hay próximas reuniones."
                          : "No upcoming meetings."
                      }
                    />
                  ) : (
                    <div className="divide-y divide-slate-100 px-5 dark:divide-white/10">
                      {upcomingMeetings
                        .slice(0, 6)
                        .map((meeting) => {
                          const change = changeByMeeting.get(
                            meeting.meeting_id,
                          );

                          const awaitingStudio = change
                            ? change.requester_role === "client"
                            : meeting.status === "pending" &&
                              meeting.creator_role === "client";

                          const awaitingClient = change
                            ? change.requester_role === "admin"
                            : meeting.status === "pending" &&
                              meeting.creator_role === "admin";

                          return (
                            <Link
                              key={meeting.meeting_id}
                              href={`/${lang}/portal/projects/${meeting.project_id}/meetings`}
                              className="group flex items-start gap-4 py-5"
                            >
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15">
                                <CalendarDays size={20} />
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="font-semibold">
                                  {meeting.title}
                                </p>

                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                  {meeting.project_name}
                                </p>

                                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                                  {formatDate(
                                    meeting.scheduled_at,
                                    lang,
                                  )}

                                  {" · "}

                                  {meeting.duration_minutes} min
                                </p>

                                <div className="mt-2 flex flex-wrap gap-2">
                                  <span
                                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                      meeting.status === "confirmed"
                                        ? "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300"
                                        : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                                    }`}
                                  >
                                    {meeting.status === "confirmed"
                                      ? es
                                        ? "Confirmada"
                                        : "Confirmed"
                                      : es
                                        ? "Pendiente"
                                        : "Pending"}
                                  </span>

                                  {awaitingStudio && (
                                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                                      {es
                                        ? "Esperando al estudio"
                                        : "Awaiting studio"}
                                    </span>
                                  )}

                                  {awaitingClient && (
                                    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                                      {es
                                        ? "Esperando al cliente"
                                        : "Awaiting client"}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <ArrowRight
                                size={18}
                                className="mt-2 shrink-0 text-slate-400 group-hover:text-blue-600"
                              />
                            </Link>
                          );
                        })}
                    </div>
                  )}
                </Card>
              </>
            )}

            {/* DELIVERIES */}

            {deliveriesResult.error ? (
              <ErrorState
                message={
                  es
                    ? "No fue posible cargar las entregas."
                    : "Unable to load deliveries."
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <StatCard
                    label={es ? "Entregas totales" : "Total deliveries"}
                    value={deliveries.length}
                    icon={<Layers size={20} />}
                  />

                  <StatCard
                    label={es ? "Próximas entregas" : "Upcoming deliveries"}
                    value={upcomingDeliveries.length}
                    icon={<CalendarDays size={20} />}
                  />

                  <StatCard
                    label={es ? "Entregas vencidas" : "Overdue deliveries"}
                    value={overdueDeliveries.length}
                    icon={<AlertCircle size={20} />}
                    tone="red"
                  />

                  <StatCard
                    label={es ? "Entregadas" : "Delivered"}
                    value={deliveredCount}
                    icon={<PackageCheck size={20} />}
                    tone="green"
                  />
                </div>

                <Card className="overflow-hidden">
                  <div className="border-b border-slate-100 p-6 dark:border-white/10">
                    <h3 className="text-lg font-semibold">
                      {es ? "Próximas entregas y vencidas" : "Upcoming and overdue deliveries"}
                    </h3>
                  </div>

                  {remainingDeliveries.length === 0 ? (
                    <EmptyState
                      message={
                        es
                          ? "No hay entregas pendientes."
                          : "No pending deliveries."
                      }
                    />
                  ) : (
                    <div className="divide-y divide-slate-100 px-5 dark:divide-white/10">
                      {[
                        ...overdueDeliveries,
                        ...upcomingDeliveries.filter(
                          (delivery) => !delivery.is_overdue,
                        ),
                        ...remainingDeliveries.filter(
                          (delivery) =>
                            !delivery.is_overdue &&
                            !upcomingDeliveries.some(
                              (item) =>
                                item.delivery_id ===
                                delivery.delivery_id,
                            ),
                        ),
                      ]
                        .slice(0, 6)
                        .map((delivery) => (
                          <Link
                            key={delivery.delivery_id}
                            href={`/${lang}/portal/projects/${delivery.project_id}/deliveries`}
                            className="group flex items-center gap-4 py-5"
                          >
                            <div
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                                delivery.is_overdue
                                  ? "bg-red-50 text-red-600 dark:bg-red-500/15"
                                  : "bg-blue-50 text-blue-600 dark:bg-blue-500/15"
                              }`}
                            >
                              <PackageCheck size={20} />
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="font-semibold">
                                {delivery.title}
                              </p>

                              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {delivery.project_name}
                              </p>

                              <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">
                                {formatDate(
                                  delivery.scheduled_at,
                                  lang,
                                )}
                              </p>
                            </div>

                            <span
                              className={`rounded-full px-3 py-1 text-xs ${
                                delivery.is_overdue
                                  ? "bg-red-50 text-red-600 dark:bg-red-500/15"
                                  : "bg-blue-50 text-blue-600 dark:bg-blue-500/15"
                              }`}
                            >
                              {delivery.is_overdue
                                ? es
                                  ? "Vencida"
                                  : "Overdue"
                                : delivery.status === "scheduled"
                                  ? es
                                    ? "Programada"
                                    : "Scheduled"
                                  : es
                                    ? "Pendiente"
                                    : "Pending"}
                            </span>
                          </Link>
                        ))}
                    </div>
                  )}
                </Card>
              </>
            )}
          </section>

          {/* ================================= */}
          {/* TASKS                             */}
          {/* ================================= */}

          <section
            id="tasks"
            className="scroll-mt-6 space-y-5"
          >
            <SectionHeading
              title={
                es ? "Operaciones del estudio" : "Studio operations"
              }
              description={
                es
                  ? "Tareas, prioridades y progreso operativo."
                  : "Tasks, priorities and operational progress."
              }
            />

            {tasksResult.error ? (
              <ErrorState
                message={
                  es
                    ? "No fue posible cargar las tareas."
                    : "Unable to load tasks."
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <StatCard
                    label={es ? "Por hacer" : "To do"}
                    value={taskCounts.todo}
                    icon={<ListTodo size={20} />}
                  />

                  <StatCard
                    label={es ? "En progreso" : "In progress"}
                    value={taskCounts.inProgress}
                    icon={<Clock size={20} />}
                    tone="amber"
                  />

                  <StatCard
                    label={es ? "Bloqueadas" : "Blocked"}
                    value={taskCounts.blocked}
                    icon={<AlertCircle size={20} />}
                    tone="red"
                  />

                  <StatCard
                    label={es ? "Completadas" : "Completed"}
                    value={taskCounts.done}
                    icon={<CheckCircle2 size={20} />}
                    tone="green"
                  />
                </div>

                <Card className="overflow-hidden">
                  <div className="border-b border-slate-100 p-6 dark:border-white/10">
                    <h3 className="text-lg font-semibold">
                      {es ? "Tareas prioritarias" : "Priority tasks"}
                    </h3>
                  </div>

                  {priorityTasks.length === 0 ? (
                    <EmptyState
                      message={
                        es
                          ? "No hay tareas pendientes."
                          : "No pending tasks."
                      }
                    />
                  ) : (
                    <div className="divide-y divide-slate-100 px-5 dark:divide-white/10">
                      {priorityTasks.map((task) => (
                        <Link
                          key={task.id}
                          href={`/${lang}/portal/projects/${task.project_id}/tasks`}
                          className="group flex items-center gap-4 py-5"
                        >
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15">
                            <ListTodo size={20} />
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">
                              {task.title}
                            </p>

                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {projectNames.get(task.project_id) ?? "—"}
                            </p>

                            <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">
                              {TASK_STATUS[task.status][es ? 0 : 1]}
                            </p>
                          </div>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              task.priority === "urgent"
                                ? "bg-red-50 text-red-600 dark:bg-red-500/15"
                                : task.priority === "high"
                                  ? "bg-orange-50 text-orange-600 dark:bg-orange-500/15"
                                  : task.priority === "medium"
                                    ? "bg-amber-50 text-amber-600 dark:bg-amber-500/15"
                                    : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                            }`}
                          >
                            {PRIORITY[task.priority][es ? 0 : 1]}
                          </span>

                          <ArrowRight
                            size={17}
                            className="shrink-0 text-slate-400 group-hover:text-blue-600"
                          />
                        </Link>
                      ))}
                    </div>
                  )}
                </Card>
              </>
            )}
          </section>

          {/* ================================= */}
          {/* TIME TRACKING                     */}
          {/* ================================= */}

          <section
            id="hours"
            className="scroll-mt-6 space-y-5"
          >
            <SectionHeading
              title={
                es ? "Registro de horas" : "Time tracking"
              }
              description={
                es
                  ? "Tiempo registrado por los miembros del estudio."
                  : "Recorded time by studio members."
              }
            />

            {timeError ? (
              <ErrorState
                message={
                  es
                    ? "No fue posible cargar todas las horas registradas."
                    : "Unable to load all recorded hours."
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <StatCard
                    label={es ? "Horas registradas" : "Recorded hours"}
                    value={`${formatHours(registeredSeconds, lang)} h`}
                    icon={<Clock size={20} />}
                  />

                  <StatCard
                    label={es ? "Registros de tiempo" : "Time entries"}
                    value={timeEntries.length}
                    icon={<Receipt size={20} />}
                  />

                  <StatCard
                    label={es ? "Miembros con horas" : "Members with entries"}
                    value={memberTime.length}
                    icon={<Layers size={20} />}
                    tone="violet"
                  />

                  <StatCard
                    label={es ? "Mi temporizador activo" : "My running timer"}
                    value={
                      timerResult.error
                        ? "—"
                        : runningTimer
                          ? 1
                          : 0
                    }
                    icon={<Timer size={20} />}
                    tone="green"
                  />
                </div>

                <div className="grid gap-5 xl:grid-cols-2">
                  <Card className="p-6">
                    <h3 className="text-lg font-semibold">
                      {es ? "Horas por miembro" : "Hours by member"}
                    </h3>

                    {memberTime.length === 0 ? (
                      <EmptyState
                        message={
                          es
                            ? "No hay horas registradas."
                            : "No recorded hours."
                        }
                      />
                    ) : (
                      <div className="mt-5 space-y-5">
                        {memberTime.map((member) => {
                          const percentage =
                            registeredSeconds > 0
                              ? (member.seconds /
                                  registeredSeconds) *
                                100
                              : 0;

                          return (
                            <div key={member.id}>
                              <div className="flex items-center justify-between gap-3 text-sm">
                                <span className="font-medium">
                                  {member.name}
                                </span>

                                <span className="font-semibold">
                                  {formatHours(
                                    member.seconds,
                                    lang,
                                  )}{" "}
                                  h
                                </span>
                              </div>

                              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                                <div
                                  className="h-full rounded-full bg-blue-600"
                                  style={{
                                    width: `${percentage}%`,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Card>

                  <Card className="p-6">
                    <h3 className="text-lg font-semibold">
                      {es ? "Mi temporizador" : "My timer"}
                    </h3>

                    {timerResult.error ? (
                      <p className="mt-5 text-sm text-red-600">
                        {es
                          ? "No fue posible cargar el temporizador."
                          : "Unable to load the timer."}
                      </p>
                    ) : !currentTimer ? (
                      <EmptyState
                        message={
                          es
                            ? "No tienes un temporizador iniciado."
                            : "You have no active or paused timer."
                        }
                      />
                    ) : (
                      <div className="mt-5">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                            currentTimer.status === "running"
                              ? "bg-green-50 text-green-600 dark:bg-green-500/15"
                              : "bg-amber-50 text-amber-600 dark:bg-amber-500/15"
                          }`}
                        >
                          {currentTimer.status === "running"
                            ? es
                              ? "En ejecución"
                              : "Running"
                            : es
                              ? "En pausa"
                              : "Paused"}
                        </span>

                        <p className="mt-5 text-3xl font-semibold tracking-tight">
                          {formatHours(
                            currentTimer.elapsed_seconds,
                            lang,
                          )}{" "}
                          h
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {es
                            ? "Tiempo al cargar el dashboard"
                            : "Elapsed time when dashboard loaded"}
                        </p>

                        <p className="mt-4 font-semibold">
                          {currentTimer.task_title}
                        </p>

                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                          {currentTimer.project_name}
                        </p>

                        <Link
                          href={`/${lang}/portal/projects/${currentTimer.project_id}/hours`}
                          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-600"
                        >
                          {es
                            ? "Abrir registro de horas"
                            : "Open time tracking"}

                          <ArrowRight size={16} />
                        </Link>
                      </div>
                    )}
                  </Card>
                </div>
              </>
            )}
          </section>

          {/* ================================= */}
          {/* NOTIFICATIONS                     */}
          {/* ================================= */}

          <section
            id="notifications"
            className="scroll-mt-6 space-y-5"
          >
            <SectionHeading
              title={
                es ? "Actividad reciente" : "Recent activity"
              }
              description={
                es
                  ? "Últimas notificaciones de tus proyectos."
                  : "Latest notifications from your projects."
              }
            />

            {notificationsResult.error ? (
              <ErrorState
                message={
                  es
                    ? "No fue posible cargar las notificaciones."
                    : "Unable to load notifications."
                }
              />
            ) : (
              <Card className="overflow-hidden">
                {notifications.length === 0 ? (
                  <EmptyState
                    message={
                      es
                        ? "No tienes notificaciones."
                        : "You have no notifications."
                    }
                  />
                ) : (
                  <div className="divide-y divide-slate-100 px-5 dark:divide-white/10">
                    {notifications.map((notification) => (
                      <Link
                        key={notification.notification_id}
                        href={`/${lang}/portal/projects/${notification.project_id}`}
                        className="group flex items-start gap-4 py-5"
                      >
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15">
                          <Bell size={20} />

                          {!notification.is_read && (
                            <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-blue-600" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold">
                            {notification.project_name}
                          </p>

                          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                            {notification.event_type
                              .replace(/[._]/g, " ")}
                          </p>

                          <p className="mt-2 text-xs text-slate-400">
                            {notification.actor_name || "D/S Studio"}

                            {" · "}

                            {formatDate(
                              notification.created_at,
                              lang,
                            )}
                          </p>
                        </div>

                        <ArrowRight
                          size={17}
                          className="mt-2 shrink-0 text-slate-400 group-hover:text-blue-600"
                        />
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </section>

          <footer className="pb-4 pt-3 text-center text-xs tracking-wider text-slate-400">
            © D/S STUDIO · MANAGEMENT PORTAL
          </footer>
        </div>
      </main>
    </PortalShell>
  );
}
