
import Link from "next/link";
import type { ReactNode } from "react";

import {
  formatDate,
  statusLabels,
  statusStyles,
  type loadProjectWorkspace,
} from "@/backend/projects/workspace";

import ProjectStatusSelector from "@/frontend/components/portal/project/ProjectStatusSelector";

type Workspace = Awaited<
  ReturnType<typeof loadProjectWorkspace>
>;

type OverviewViewProps = {
  data: Workspace;
};

const cardStyle =
  "min-w-0 rounded-[22px] border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#111820]";

const mutedStyle =
  "text-slate-500 dark:text-slate-400";

function DashboardCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`${cardStyle} ${className}`}>
      {children}
    </section>
  );
}

function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
          {title}
        </h2>

        {subtitle && (
          <p className={`mt-1 text-sm ${mutedStyle}`}>
            {subtitle}
          </p>
        )}
      </div>

      {action}
    </div>
  );
}

function SectionLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-100 dark:bg-white/5 dark:text-violet-300 dark:hover:bg-white/10"
    >
      {children}
      <span aria-hidden="true">↗</span>
    </Link>
  );
}

function ProgressDonut({
  value,
  completed,
  total,
  es,
}: {
  value: number;
  completed: number;
  total: number;
  es: boolean;
}) {
  const safe = Math.max(0, Math.min(100, value));

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className="relative flex h-40 w-40 shrink-0 items-center justify-center rounded-full"
        style={{
          background: `conic-gradient(
            #6d45ef 0% ${safe}%,
            #bce9d0 ${safe}% 100%
          )`,
        }}
        role="img"
        aria-label={`${safe}% ${
          es ? "completado" : "completed"
        }`}
      >
        <div className="flex h-[108px] w-[108px] flex-col items-center justify-center rounded-full bg-white dark:bg-[#111820]">
          <span className="text-3xl font-bold tracking-tight">
            {safe}%
          </span>

          <span className={`mt-1 text-xs ${mutedStyle}`}>
            {es ? "Completado" : "Completed"}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-4 text-xs">
        <span className={`flex items-center gap-2 ${mutedStyle}`}>
          <span className="h-2.5 w-2.5 rounded-full bg-violet-600" />
          {completed} {es ? "hechas" : "done"}
        </span>

        <span className={`flex items-center gap-2 ${mutedStyle}`}>
          <span className="h-2.5 w-2.5 rounded-full bg-[#bce9d0]" />
          {Math.max(0, total - completed)}{" "}
          {es ? "restantes" : "remaining"}
        </span>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-3 last:border-0 dark:border-white/10">
      <span className={`text-sm ${mutedStyle}`}>
        {label}
      </span>

      <span className="max-w-[62%] break-words text-right text-sm font-medium">
        {value}
      </span>
    </div>
  );
}

function SmallStat({
  label,
  value,
  detail,
  accent = "default",
}: {
  label: string;
  value: ReactNode;
  detail?: string;
  accent?: "default" | "violet" | "emerald";
}) {
  const valueColor =
    accent === "violet"
      ? "text-violet-600 dark:text-violet-400"
      : accent === "emerald"
        ? "text-emerald-600 dark:text-emerald-400"
        : "";

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 p-4 dark:border-white/10">
      <p className={`text-xs sm:text-sm ${mutedStyle}`}>
        {label}
      </p>

      <p
        className={`mt-3 break-words text-xl font-semibold tracking-tight sm:text-2xl ${valueColor}`}
      >
        {value}
      </p>

      {detail && (
        <p className={`mt-2 text-xs ${mutedStyle}`}>
          {detail}
        </p>
      )}
    </div>
  );
}

function TaskBadge({
  status,
  es,
}: {
  status: string;
  es: boolean;
}) {
  const normalized = status.toLowerCase();

  const completed = normalized === "done";

  const inProgress = [
    "in_progress",
    "in-progress",
    "doing",
  ].includes(normalized);

  const label = completed
    ? es
      ? "Completada"
      : "Completed"
    : inProgress
      ? es
        ? "En progreso"
        : "In progress"
      : ["todo", "pending", "open"].includes(normalized)
        ? es
          ? "Pendiente"
          : "Pending"
        : status.replace(/_/g, " ");

  const style = completed
    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
    : inProgress
      ? "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300"
      : "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300";

  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${style}`}
    >
      {label}
    </span>
  );
}

export default function OverviewView({
  data,
}: OverviewViewProps) {
  const {
    lang,
    es,
    project,
    isAdmin,
    canManage,
    clientResult,
    clientLogoUrl,
    tasksResult,
    tasks,
    completedTasks,
    progress,
    members,
    memberProfiles,
    projectType,
  } = data;

  const basePath =
    `/${lang}/portal/projects/${project.id}`;

  const businessName =
    clientResult?.data?.business_name || project.name;

  const initials =
    businessName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word: string) => word.charAt(0))
      .join("")
      .toUpperCase() || "DS";

  const country =
    project.country === "CA"
      ? es
        ? "Canadá"
        : "Canada"
      : project.country === "CO"
        ? "Colombia"
        : project.country;

  const taskError = Boolean(tasksResult.error);

  const remainingTasks = Math.max(
    0,
    tasks.length - completedTasks,
  );

  const pendingTasks = tasks
    .filter((task) => task.status !== "done")
    .sort((a, b) => {
      if (!a.due_on && !b.due_on) return 0;
      if (!a.due_on) return 1;
      if (!b.due_on) return -1;
      return a.due_on.localeCompare(b.due_on);
    })
    .slice(0, 4);

  const getAssignee = (userId: string | null) => {
    if (!userId) {
      return es ? "Sin asignar" : "Unassigned";
    }

    return (
      memberProfiles.find(
        (member) => member.id === userId,
      )?.full_name ??
      (es ? "Miembro asignado" : "Assigned member")
    );
  };

  const nextDueTask = tasks
    .filter(
      (task) =>
        task.status !== "done" && Boolean(task.due_on),
    )
    .sort((a, b) =>
      (a.due_on ?? "").localeCompare(b.due_on ?? ""),
    )[0];

  return (
    <div className="min-w-0 space-y-5 text-slate-900 dark:text-slate-100">
      {/* =====================================================
          TOP ROW: PROJECT + WORK PLAN
      ===================================================== */}

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.65fr)]">
        {/* PROJECT CARD */}

        <DashboardCard className="p-5 sm:p-6">
          <SectionHeader
            title={es ? "Proyecto" : "Project"}
            action={
              <span className="rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                {project.currency}
              </span>
            }
          />

          <div className="mt-6 flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/5">
              {clientLogoUrl ? (
                <img
                  src={clientLogoUrl}
                  alt={`${businessName} logo`}
                  className="h-full w-full object-contain p-2"
                />
              ) : (
                <span className="text-xl font-bold text-violet-600 dark:text-violet-400">
                  {initials}
                </span>
              )}
            </div>

            <div className="min-w-0">
              <h3 className="break-words text-xl font-semibold">
                {project.name}
              </h3>

              <p className={`mt-1 text-sm ${mutedStyle}`}>
                {businessName}
              </p>
            </div>
          </div>

          {project.description && (
            <p className="mt-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {project.description}
            </p>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4 dark:border-white/10">
            <h3 className="mb-2 text-sm font-semibold">
              {es
                ? "Información general"
                : "General information"}
            </h3>

            {projectType && (
              <DetailRow
                label={es ? "Tipo de proyecto" : "Project type"}
                value={projectType}
              />
            )}

            <DetailRow
              label={es ? "País" : "Country"}
              value={country}
            />

            <DetailRow
              label={es ? "Inicio" : "Start"}
              value={formatDate(project.starts_on, lang)}
            />

            <DetailRow
              label={es ? "Entrega" : "Due"}
              value={formatDate(project.due_on, lang)}
            />

            <DetailRow
              label={es ? "Duración" : "Duration"}
              value={
                project.estimated_weeks
                  ? `${project.estimated_weeks} ${
                      es ? "semanas" : "weeks"
                    }`
                  : "—"
              }
            />

            {isAdmin && (
              <DetailRow
                label={es ? "Equipo" : "Team"}
                value={`${members.length} ${
                  es ? "integrantes" : "members"
                }`}
              />
            )}

          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {isAdmin && (
              <SectionLink href={`${basePath}/members`}>
                {es ? "Ver equipo" : "View team"}
              </SectionLink>
            )}

            {canManage && (
              <SectionLink href={`${basePath}/access`}>
                {es ? "Gestionar acceso" : "Manage access"}
              </SectionLink>
            )}
          </div>
        </DashboardCard>

        {/* WORK PLAN */}

        <DashboardCard className="p-5 sm:p-6">
          <SectionHeader
            title={es ? "Plan de trabajo" : "Work plan"}
            subtitle={
              es
                ? "Progreso, pendientes y próximas entregas"
                : "Progress, pending tasks and upcoming deadlines"
            }
            action={
              <SectionLink href={`${basePath}/tasks`}>
                {es ? "Ver tareas" : "View tasks"}
              </SectionLink>
            }
          />

          {taskError ? (
            <p className={`mt-8 text-sm ${mutedStyle}`}>
              {es
                ? "No se pudo cargar la información de tareas."
                : "Task information could not be loaded."}
            </p>
          ) : (
            <>
              <div className="mt-7 grid items-center gap-7 lg:grid-cols-[auto_minmax(0,1fr)]">
                <ProgressDonut
                  value={progress}
                  completed={completedTasks}
                  total={tasks.length}
                  es={es}
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <SmallStat
                    label={es ? "Total de tareas" : "Total tasks"}
                    value={tasks.length}
                  />

                  <SmallStat
                    label={es ? "Completadas" : "Completed"}
                    value={completedTasks}
                    accent="violet"
                  />

                  <SmallStat
                    label={es ? "Por completar" : "Remaining"}
                    value={remainingTasks}
                  />

                  <SmallStat
                    label={es ? "Próxima entrega" : "Next deadline"}
                    value={
                      nextDueTask
                        ? formatDate(nextDueTask.due_on, lang)
                        : "—"
                    }
                    detail={
                      nextDueTask?.title ??
                      (es
                        ? "Sin entregas programadas"
                        : "No scheduled deadlines")
                    }
                  />
                </div>
              </div>

              <div className="mt-7 border-t border-slate-100 pt-5 dark:border-white/10">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold">
                    {es
                      ? "Próximas tareas"
                      : "Upcoming tasks"}
                  </h3>

                  <span className={`text-xs ${mutedStyle}`}>
                    {remainingTasks}{" "}
                    {es ? "sin completar" : "unfinished"}
                  </span>
                </div>

                {pendingTasks.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 px-4 py-6 text-center dark:bg-white/5">
                    <p className="text-sm font-medium">
                      {tasks.length === 0
                        ? es
                          ? "Todavía no hay tareas registradas"
                          : "No tasks registered yet"
                        : es
                          ? "Todas las tareas están completadas"
                          : "All tasks are completed"}
                    </p>

                    <p className={`mt-2 text-xs ${mutedStyle}`}>
                      {es
                        ? "Puedes administrar el plan desde la sección Tareas."
                        : "Manage the work plan from the Tasks section."}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-white/10">
                    {pendingTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex flex-wrap items-start justify-between gap-3 py-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-semibold">
                            {task.title}
                          </p>

                          <div className={`mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs ${mutedStyle}`}>
                            <span>
                              {getAssignee(task.assigned_to)}
                            </span>

                            <span>
                              {task.due_on
                                ? formatDate(task.due_on, lang)
                                : es
                                  ? "Sin fecha"
                                  : "No due date"}
                            </span>
                          </div>
                        </div>

                        <TaskBadge
                          status={task.status}
                          es={es}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </DashboardCard>
      </div>

      {/* Project administration remains in the overview.
          Finance is rendered separately by AdminFinanceDashboard. */}
      <div className="min-w-0">
        {/* PROJECT MANAGEMENT */}

        <DashboardCard className="p-5 sm:p-6">
          <SectionHeader
            title={
              es
                ? "Administración del proyecto"
                : "Project management"
            }
            subtitle={
              es
                ? "Estado actual y herramientas de administración"
                : "Current status and management tools"
            }
          />

          <div className="mt-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-white/5">
              <span className={`text-sm ${mutedStyle}`}>
                {es ? "Estado actual" : "Current status"}
              </span>

              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                  statusStyles[project.status] ??
                  "border-slate-200 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/10 dark:text-slate-300"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-current" />

                {statusLabels[project.status]?.[
                  es ? "es" : "en"
                ] ?? project.status}
              </span>
            </div>

            <ProjectStatusSelector
              projectId={project.id}
              initialStatus={project.status}
              lang={lang}
              canManage={canManage}
            />
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-5 dark:border-white/10">
            <SectionLink href={`${basePath}/tasks`}>
              {es ? "Tareas" : "Tasks"}
            </SectionLink>

            <SectionLink href={`${basePath}/contracts`}>
              {es ? "Contratos" : "Contracts"}
            </SectionLink>

            <SectionLink href={`${basePath}/payments`}>
              {es ? "Pagos" : "Payments"}
            </SectionLink>

            {isAdmin && (
              <SectionLink href={`${basePath}/hours`}>
                {es ? "Horas" : "Hours"}
              </SectionLink>
            )}

            {canManage && (
              <SectionLink href={`${basePath}/access`}>
                {es ? "Acceso" : "Access"}
              </SectionLink>
            )}
          </div>
        </DashboardCard>
      </div>
    </div>
  );
}
