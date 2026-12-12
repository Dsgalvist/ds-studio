import { Building2, ListTodo, CalendarDays, Users, Wallet, Clock, PackageCheck, CheckCircle2, MinusCircle } from "lucide-react";
import Link from "next/link";
import ProjectStatusControl from "@/frontend/components/portal/project/ProjectStatusControl";
import ProjectEditForm from "@/frontend/components/portal/project/ProjectEditForm";

import { Suspense } from "react";
import { connection } from "next/server";

import {
  loadProjectWorkspace,
  statusLabels,
  statusStyles,
  MetricCard,
  SectionHeading,
  panel,
  type Props,
} from "@/backend/projects/workspace";

export const instant = false;

// ============================================================
// LOADING STATE
// ============================================================

function OverviewLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" />

        <p className="text-sm text-slate-500 dark:text-slate-400">
          Loading overview...
        </p>
      </div>
    </div>
  );
}

// ============================================================
// PROJECT OVERVIEW
// ============================================================

async function OverviewContent({
  params,
}: Props) {
  await connection();

  const data = await loadProjectWorkspace({
    params,
  });

  const {
    es,
    lang,
    id,
    project,
    company,
    finance,
    progressSummary,
    timeSummary,
    deliverySummary,
    errors,
    money,
  } = data;

  const status = statusLabels[project.status];

  // ==========================================================
  // MODULE NAVIGATION
  // ==========================================================

  const navigation = [
    {
      title: es ? "Tareas" : "Tasks",

      description: es
        ? "Actividades y progreso del proyecto."
        : "Project activities and progress.",

      href: `/${lang}/portal/projects/${id}/tasks`,

      icon: ListTodo,
    },
    {
      title: es ? "Reuniones" : "Meetings",

      description: es
        ? "Agenda y solicitudes de reunión."
        : "Agenda and meeting requests.",

      href: `/${lang}/portal/projects/${id}/meetings`,

      icon: CalendarDays,
    },
    {
      title: es ? "Miembros" : "Members",

      description: es
        ? "Equipo asignado al proyecto."
        : "Assigned project team.",

      href: `/${lang}/portal/projects/${id}/members`,

      icon: Users,
    },
    {
      title: es ? "Finanzas" : "Finances",

      description: es
        ? "Servicios y pagos registrados."
        : "Services and recorded payments.",

      href: `/${lang}/portal/projects/${id}/payments`,

      icon: Wallet,
    },
  ];

  if (data.canManage) {
    navigation.push({
      title: es
        ? "Registro de horas"
        : "Time tracking",

      description: es
        ? "Temporizador y registros de trabajo."
        : "Timer and work entries.",

      href: `/${lang}/portal/projects/${id}/hours`,

      icon: Clock,
    });
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <main className="mx-auto max-w-[1500px] space-y-7 p-4 sm:p-6 lg:p-8">

      {/* ================================================= */}
      {/* PROJECT INFORMATION                               */}
      {/* ================================================= */}

      <section className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600">
              D/S Studio · {es ? "Proyecto" : "Project"}
            </p>

            <h1 className="mt-3 break-words text-3xl font-bold tracking-tight">
              {company?.name ?? (es ? "Empresa" : "Company")} · {project.currency}
            </h1>

            <p className="mt-2 break-words text-sm text-blue-600 dark:text-blue-400">
              {project.service_type}
            </p>

            <p className="mt-3 break-words text-sm font-semibold">
              {project.name}
            </p>
          </div>

          <div className="flex flex-col items-end gap-1">
          <span
            className={`rounded-full border px-4 py-2 text-xs font-semibold ${statusStyles[project.status]}`}
          >
            {es ? status.es : status.en}
          </span>
            {data.canManage && <ProjectStatusControl key={`${id}:${project.status}`} lang={lang} projectId={id} current={project.status} options={(["lead", "pending", "active", "on_hold", "completed", "cancelled"] as const).map(value => ({ value, label: es ? statusLabels[value].es : statusLabels[value].en }))} />}
          </div>
        </div>

        <div className="grid items-center gap-6" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" }}>
          <div className="min-w-0 flex-1">
        <p className="mt-6 whitespace-pre-wrap text-sm leading-7 text-slate-600 dark:text-slate-300">
          {project.description ||
            (es
              ? "No se ha agregado una descripción."
              : "No description has been added.")}
        </p>

        <div className="mt-6 flex flex-wrap gap-5 border-t border-slate-100 pt-5 dark:border-white/10">
          <div>
            <p className="text-xs text-slate-500">
              {es ? "Empresa" : "Company"}
            </p>

            <p className="mt-1 text-sm font-semibold">
              {company?.name ?? "—"}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              {es ? "Servicio" : "Service"}
            </p>

            <p className="mt-1 text-sm font-semibold">
              {project.service_type}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">
              {es ? "Moneda" : "Currency"}
            </p>

            <p className="mt-1 text-sm font-semibold">
              {project.currency}
            </p>
          </div>
        </div>

        {data.canManage && (
          <ProjectEditForm lang={lang} project={project} company={company ?? null} logoUrl={data.companyLogoUrl ?? null} />
        )}
          </div>
          <div className="flex min-w-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10" style={{ width: "100%", maxWidth: 320, height: 180, boxSizing: "border-box", justifySelf: "end" }}>
            {data.companyLogoUrl ? <img src={data.companyLogoUrl} alt={company?.name ?? "Company"} className="block object-contain" style={{ width: "100%", height: "100%", maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} /> : <Building2 aria-label={es ? "Sin logo empresarial" : "No company logo"} className="h-16 w-16 text-slate-400" />}
          </div>
        </div>
      </section>

      {/* ================================================= */}
      {/* PROJECT METRICS                                   */}
      {/* ================================================= */}

      <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <MetricCard
          label={es ? "Progreso" : "Progress"}
          value={
            progressSummary
              ? `${Math.round(
                  progressSummary.completion_percentage,
                )}%`
              : "—"
          }
          description={
            progressSummary
              ? es
                ? `${progressSummary.completed_tasks} de ${progressSummary.total_tasks} tareas completadas`
                : `${progressSummary.completed_tasks} of ${progressSummary.total_tasks} tasks completed`
              : es
                ? "Progreso no disponible"
                : "Progress unavailable"
          }
          icon={<CheckCircle2 className="h-5 w-5" />}
          accent="blue"
          progress={
            progressSummary?.completion_percentage ??
            undefined
          }
        />

        <MetricCard
          label={
            es
              ? "Valor acordado"
              : "Agreed amount"
          }
          value={
            finance
              ? money(finance.agreed_amount)
              : "—"
          }
          description={
            es
              ? "Servicios activos"
              : "Active services"
          }
          icon={<Wallet className="h-5 w-5" />}
          accent="emerald"
        />

        <MetricCard
          label={
            es
              ? "Horas registradas"
              : "Recorded hours"
          }
          value={
            timeSummary
              ? `${Number(
                  timeSummary.total_hours,
                ).toFixed(2)} h`
              : "—"
          }
          description={
            es
              ? "Tiempo total del proyecto"
              : "Total project time"
          }
          icon={<Clock className="h-5 w-5" />}
          accent="violet"
        />

        <MetricCard
          label={
            es
              ? "Entregas pendientes"
              : "Remaining deliveries"
          }
          value={
            deliverySummary
              ? String(
                  deliverySummary.remaining_deliveries,
                )
              : "—"
          }
          description={
            es
              ? "Entregas por completar"
              : "Deliveries to complete"
          }
          icon={<PackageCheck className="h-5 w-5" />}
          accent="amber"
        />
      </section>

      {/* ================================================= */}
      {/* PROJECT SCOPE                                     */}
      {/* ================================================= */}

      <section className="grid gap-5 lg:grid-cols-2">
        <article className={panel}>
          <SectionHeading
            icon={<CheckCircle2 className="h-5 w-5" />}
            title={
              es
                ? "Alcance incluido"
                : "Included scope"
            }
            subtitle={
              es
                ? "Servicios y actividades contempladas."
                : "Included services and activities."
            }
            accent="emerald"
          />

          <p className="whitespace-pre-wrap text-sm leading-7 text-slate-600 dark:text-slate-300">
            {project.included_scope ||
              (es
                ? "Alcance por definir."
                : "Scope to be defined.")}
          </p>
        </article>

        <article className={panel}>
          <SectionHeading
            icon={<MinusCircle className="h-5 w-5" />}
            title={
              es
                ? "Alcance excluido"
                : "Excluded scope"
            }
            subtitle={
              es
                ? "Actividades no contempladas."
                : "Activities outside the scope."
            }
            accent="amber"
          />

          <p className="whitespace-pre-wrap text-sm leading-7 text-slate-600 dark:text-slate-300">
            {project.excluded_scope ||
              (es
                ? "No se han especificado exclusiones."
                : "No exclusions have been specified.")}
          </p>
        </article>
      </section>

      {/* ================================================= */}
      {/* TASK PROGRESS                                     */}
      {/* ================================================= */}

      <section className={panel}>
        <SectionHeading
          icon={<CheckCircle2 className="h-5 w-5" />}
          title={
            es
              ? "Progreso de tareas"
              : "Task progress"
          }
          subtitle={
            es
              ? "Estado actual de las actividades."
              : "Current status of project activities."
          }
          accent="blue"
        />

        {errors.tasks ? (
          <p
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {es
              ? "No fue posible cargar las tareas."
              : "Unable to load tasks."}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                {
                  label: es ? "Por hacer" : "To do",

                  value: data.tasks.filter(
                    (task) => task.status === "todo",
                  ).length,

                  color:
                    "text-slate-600 dark:text-slate-300",
                },
                {
                  label: es
                    ? "En progreso"
                    : "In progress",

                  value: data.tasks.filter(
                    (task) =>
                      task.status === "in_progress",
                  ).length,

                  color:
                    "text-blue-600 dark:text-blue-300",
                },
                {
                  label: es
                    ? "Bloqueadas"
                    : "Blocked",

                  value: data.tasks.filter(
                    (task) =>
                      task.status === "blocked",
                  ).length,

                  color:
                    "text-red-600 dark:text-red-300",
                },
                {
                  label: es
                    ? "Completadas"
                    : "Completed",

                  value: data.tasks.filter(
                    (task) => task.status === "done",
                  ).length,

                  color:
                    "text-emerald-600 dark:text-emerald-300",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.label}
                  </p>

                  <p
                    className={`mt-3 text-2xl font-bold ${item.color}`}
                  >
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            <Link
              href={`/${lang}/portal/projects/${id}/tasks`}
              className="mt-6 inline-flex text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              {es
                ? "Ver todas las tareas →"
                : "View all tasks →"}
            </Link>
          </>
        )}
      </section>

      {/* ================================================= */}
      {/* FINANCIAL SUMMARY                                 */}
      {/* ================================================= */}

      <section className={panel}>
        <SectionHeading
          icon={<Wallet className="h-5 w-5" />}
          title={
            es
              ? "Resumen financiero"
              : "Financial summary"
          }
          subtitle={
            es
              ? "Presupuesto y pagos del proyecto."
              : "Project budget and payments."
          }
          accent="emerald"
        />

        {errors.finance || !finance ? (
          <p
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {es
              ? "No fue posible cargar las finanzas."
              : "Unable to load financial data."}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
              {[
                {
                  label: es
                    ? "Presupuesto inicial"
                    : "Initial budget",

                  value: finance.initial_amount,
                },
                {
                  label: es
                    ? "Servicios adicionales"
                    : "Additional services",

                  value: finance.additional_amount,
                },
                {
                  label: es
                    ? "Valor acordado"
                    : "Agreed amount",

                  value: finance.agreed_amount,
                },
                {
                  label: es
                    ? "Pagos recibidos"
                    : "Received payments",

                  value: finance.received_amount,
                },
                {
                  label: es
                    ? "Saldo pendiente"
                    : "Outstanding balance",

                  value: finance.outstanding_amount,
                },
                {
                  label: es
                    ? "Saldo a favor"
                    : "Credit balance",

                  value: finance.credit_amount,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl bg-slate-50 p-4 dark:bg-white/5"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.label}
                  </p>

                  <p className="mt-3 break-words text-xl font-semibold">
                    {money(item.value)}
                  </p>
                </div>
              ))}
            </div>

            <Link
              href={`/${lang}/portal/projects/${id}/payments`}
              className="mt-6 inline-flex text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              {es
                ? "Ver información financiera →"
                : "View financial information →"}
            </Link>
          </>
        )}
      </section>

      {/* ================================================= */}
      {/* PROJECT DELIVERIES                                */}
      {/* ================================================= */}

      <section className={panel}>
        <SectionHeading
          icon={<PackageCheck className="h-5 w-5" />}
          title={
            es ? "Entregas" : "Deliveries"
          }
          subtitle={
            es
              ? "Seguimiento de los entregables."
              : "Project deliverable tracking."
          }
          accent="violet"
        />

        {errors.deliveries ? (
          <p
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {es
              ? "No fue posible cargar las entregas."
              : "Unable to load deliveries."}
          </p>
        ) : data.deliveries.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 px-5 py-8 text-center dark:bg-white/5">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "No hay entregas registradas."
                : "No recorded deliveries."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/10">
            {data.deliveries.map((delivery) => {
              const labels = {
                pending: es
                  ? "Pendiente"
                  : "Pending",

                scheduled: es
                  ? "Programada"
                  : "Scheduled",

                delivered: es
                  ? "Entregada"
                  : "Delivered",

                cancelled: es
                  ? "Cancelada"
                  : "Cancelled",
              };

              const styles = {
                pending:
                  "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",

                scheduled:
                  "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",

                delivered:
                  "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",

                cancelled:
                  "bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-slate-400",
              };

              return (
                <div
                  key={delivery.delivery_id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {delivery.title}
                    </p>

                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {delivery.scheduled_at
                        ? new Intl.DateTimeFormat(
                            es ? "es-CO" : "en-CA",
                            {
                              dateStyle: "medium",
                              timeStyle: "short",
                              timeZone:
                                "America/Edmonton",
                            },
                          ).format(
                            new Date(
                              delivery.scheduled_at,
                            ),
                          )
                        : es
                          ? "Sin fecha"
                          : "No date"}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      delivery.is_overdue
                        ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300"
                        : styles[delivery.status]
                    }`}
                  >
                    {delivery.is_overdue
                      ? es
                        ? "Vencida"
                        : "Overdue"
                      : labels[delivery.status]}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ================================================= */}
      {/* MODULE NAVIGATION                                 */}
      {/* ================================================= */}

      <section>
        <div className="mb-5">
          <h2 className="text-xl font-semibold tracking-tight">
            {es
              ? "Espacio de trabajo"
              : "Workspace"}
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {es
              ? "Accede a los módulos de tu proyecto."
              : "Access your project modules."}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`${panel} group transition hover:border-blue-400`}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-xl text-blue-600 dark:bg-blue-500/15">
                <item.icon className="h-5 w-5" />
              </span>

              <h3 className="mt-4 font-semibold group-hover:text-blue-600">
                {item.title}
              </h3>

              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                {item.description}
              </p>

              <p className="mt-5 text-sm font-semibold text-blue-600">
                {es
                  ? "Abrir módulo →"
                  : "Open module →"}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* ================================================= */}
      {/* FOOTER                                            */}
      {/* ================================================= */}

      <footer className="pb-4 pt-3 text-center text-xs tracking-wider text-slate-400">
        © D/S STUDIO · PROJECT WORKSPACE
      </footer>
    </main>
  );
}

// ============================================================
// PROJECT OVERVIEW PAGE
// ============================================================

export default function OverviewPage({
  params,
}: Props) {
  return (
    <Suspense fallback={<OverviewLoading />}>
      <OverviewContent params={params} />
    </Suspense>
  );
}
