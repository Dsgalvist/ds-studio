
"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";

import TasksView from "@/frontend/components/portal/project/TasksView";
import NotificationBell, {
  type Notification,
} from "@/frontend/components/portal/NotificationBell";
import ThemeToggle from "@/frontend/components/portal/ThemeToggle";
import { logout } from "@/backend/auth/actions";

type Member = {
  id: string;
  name: string;
  role: "client" | "studio";
};

type Task = {
  id: string;
  title: string;
  status: string;
  description?: string | null;
  due_on?: string | null;
  assigned_to?: string | null;
  completed_at?: string | null;
  completed_by?: string | null;
};

type Charge = {
  id: string;
  description: string;
  amount: string | number;
  status: string;
  created_at: string;
  voided_at?: string | null;
};

type Props = {
  lang: string;
  projectId: string;
  projectName: string;
  name: string;
  currentUserId?: string;
  project?: {
    description?: string | null;
    status?: string | null;
    starts_on?: string | null;
    due_on?: string | null;
    estimated_weeks?: number | null;
    currency?: string | null;
  };
  businessName?: string | null;
  logoUrl?: string | null;
  members?: Member[];
  tasks?: Task[] | null;
  charges?: Charge[] | null;
  meetingsContent?: ReactNode;
  meetingsError?: string | null;
  progress?: number | null;
  agreedPrice?: number | null;
  receivedAmount?: number | null;
  reportedHours?: number | null;
  notifications?: Notification[];
  notificationsAvailable?: boolean;
  tasksError?: string | null;
};

const items = [
  { id: "project", es: "Proyecto", en: "Project", icon: "▣" },
  { id: "finance", es: "Resumen financiero", en: "Financial summary", icon: "▥" },
  { id: "members", es: "Miembros", en: "Members", icon: "♙" },
  { id: "hours", es: "Horas", en: "Hours", icon: "◷" },
  { id: "tasks", es: "Tareas", en: "Tasks", icon: "☑" },
  { id: "meetings", es: "Reuniones", en: "Meetings", icon: "▦" },
];

function dateLabel(
  value: string | null | undefined,
  lang: string,
) {
  if (!value) return lang === "es" ? "No definida" : "Not set";

  const date = new Date(`${value.slice(0, 10)}T12:00:00`);

  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(
        lang === "es" ? "es-CO" : "en-CA",
        { day: "numeric", month: "short", year: "numeric" },
      ).format(date);
}

function moneyLabel(
  amount: number | null | undefined,
  currency: string,
  lang: string,
) {
  if (amount == null || !Number.isFinite(amount)) {
    return lang === "es" ? "Por confirmar" : "To be confirmed";
  }

  try {
    return new Intl.NumberFormat(
      lang === "es" ? "es-CO" : "en-CA",
      { style: "currency", currency },
    ).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || "")
      .join("")
      .toUpperCase() || "DS"
  );
}

export default function ClientProjectHome({
  lang,
  projectId,
  projectName,
  name,
  currentUserId,
  project,
  businessName,
  logoUrl,
  members = [],
  tasks,
  progress,
  charges,
  meetingsContent,
  meetingsError,
  agreedPrice,
  receivedAmount,
  reportedHours,
  notifications = [],
  notificationsAvailable = true,
  tasksError = null,
}: Props) {
  const es = lang === "es";

  const [mobileMenu, setMobileMenu] = useState(false);
  const [active, setActive] = useState("project");

  const activeCharges = (charges ?? []).filter(
    (charge) => charge.status === "active",
  );

  const additionsTotal = activeCharges.reduce(
    (sum, charge) => sum + Number(charge.amount),
    0,
  );

  const firstName =
    name.trim().split(/\s+/)[0] ||
    (es ? "cliente" : "there");

  const back = `/${lang}/portal/client/dashboard`;
  const status = project?.status || "pending";

  const statuses: Record<string, [string, string]> = {
    active: ["Activo", "Active"],
    pending: ["Pendiente", "Pending"],
    on_hold: ["En pausa", "On hold"],
    completed: ["Completado", "Completed"],
    cancelled: ["Cancelado", "Cancelled"],
    lead: ["Prospecto", "Lead"],
  };

  const statusText = statuses[status]?.[es ? 0 : 1] || status;

  const percent =
    progress == null
      ? null
      : Math.max(0, Math.min(100, Math.round(progress)));

  const currency = project?.currency || "CAD";

  const displayedMembers = members.some(
    (member) => member.id === currentUserId,
  )
    ? members
    : currentUserId
      ? [
          {
            id: currentUserId,
            name,
            role: "client" as const,
          },
          ...members,
        ]
      : members;

  const sectionCard =
    "scroll-mt-24 rounded-[22px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#151E2B] sm:p-6";

  const muted = "text-slate-500 dark:text-slate-400";

  function navTo(id: string) {
    setActive(id);
    setMobileMenu(false);

    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const sidebar = (
    <>
      <Link
        href={back}
        className="block px-3 pb-1 text-2xl font-black tracking-[0.07em] text-white"
      >
        D/S STUDIO
      </Link>

      <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.4em] text-slate-400">
        Client portal
      </p>

      <div className="mt-7 flex items-center gap-3 rounded-2xl border border-white/15 bg-white/5 p-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 font-bold text-white">
          {initials(name)}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">
            {name || (es ? "Cliente" : "Client")}
          </p>

          <p className="text-xs text-slate-400">
            {es ? "Cliente · Tú" : "Client · You"}
          </p>

          {businessName && (
            <p className="mt-1 truncate text-[11px] text-slate-400">
              {businessName}
            </p>
          )}
        </div>
      </div>

      <nav
        aria-label={
          es ? "Navegación del proyecto" : "Project navigation"
        }
        className="mt-6 flex-1 space-y-1"
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => navTo(item.id)}
            className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium transition ${
              active === item.id
                ? "bg-blue-600 text-white"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            <span
              className="w-6 text-center text-xl"
              aria-hidden="true"
            >
              {item.icon}
            </span>

            {es ? item.es : item.en}
          </button>
        ))}

        <div
          aria-disabled="true"
          className="flex items-center gap-3 px-4 py-3 text-sm text-slate-500"
        >
          <span className="w-6 text-center">♧</span>
          {es
            ? "Pagos · Próximamente"
            : "Payments · Coming soon"}
        </div>

        <div
          aria-disabled="true"
          className="flex items-center gap-3 px-4 py-3 text-sm text-slate-500"
        >
          <span className="w-6 text-center">▤</span>
          {es
            ? "Contratos · Próximamente"
            : "Contracts · Coming soon"}
        </div>
      </nav>

      {notificationsAvailable && (
        <div className="mt-4 rounded-xl bg-white text-slate-900 dark:bg-[#151E2B] dark:text-white">
          <NotificationBell
            lang={lang}
            notifications={notifications}
          />
        </div>
      )}

      <div className="mt-5 space-y-3 border-t border-white/15 pt-5">
        <Link
          href={back}
          className="block rounded-xl px-4 py-2 text-sm text-slate-200 hover:bg-white/10"
        >
          ← {es ? "Mis proyectos" : "My projects"}
        </Link>

        <div className="flex items-center gap-3 px-4 text-sm text-slate-300">
          <span>◐</span>
          <span>{es ? "Apariencia" : "Appearance"}</span>
          <ThemeToggle lang={lang} />
        </div>

        <form action={logout}>
          <input
            type="hidden"
            name="locale"
            value={lang}
          />

          <button
            type="submit"
            className="w-full rounded-xl px-4 py-2 text-left text-sm text-slate-200 hover:bg-white/10"
          >
            ⇥ &nbsp;{es ? "Cerrar sesión" : "Sign out"}
          </button>
        </form>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh bg-[#F3F6FB] text-slate-950 dark:bg-[#0B1018] dark:text-white md:flex">
      <aside className="sticky top-0 hidden h-dvh w-[272px] shrink-0 flex-col overflow-y-auto bg-[#0D1728] px-4 py-7 md:flex">
        {sidebar}
      </aside>

      <div className="sticky top-0 z-30 flex items-center justify-between bg-[#0D1728] px-4 py-3 text-white md:hidden">
        <strong className="tracking-widest">
          D/S STUDIO
        </strong>

        <button
          type="button"
          onClick={() => setMobileMenu(!mobileMenu)}
          aria-label={es ? "Abrir menú" : "Open menu"}
          aria-expanded={mobileMenu}
          className="rounded-lg border border-white/20 px-3 py-2"
        >
          ☰
        </button>
      </div>

      {mobileMenu && (
        <aside className="fixed inset-x-0 top-[52px] bottom-0 z-40 flex flex-col overflow-y-auto bg-[#0D1728] p-5">
          {sidebar}
        </aside>
      )}

      <main className="min-w-0 flex-1">
        <div className="border-b border-slate-200 bg-white px-5 py-4 text-sm text-slate-500 dark:border-white/10 dark:bg-[#151E2B] dark:text-slate-300 sm:px-8">
          <Link
            href={back}
            className="hover:text-blue-600"
          >
            ⌂ &nbsp;
            {es ? "Portal del cliente" : "Client portal"}
          </Link>

          <span className="mx-2">›</span>

          <span className="font-semibold text-slate-900 dark:text-white">
            {es ? "Proyecto" : "Project"}
          </span>
        </div>

        <div className="mx-auto max-w-[1450px] space-y-6 p-4 sm:p-8">
          <header>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
              {es
                ? `¡Qué gusto verte de nuevo, ${firstName}!`
                : `Great to see you again, ${firstName}!`}
            </h1>

            <p className={`mt-2 text-sm sm:text-base ${muted}`}>
              {es
                ? "Consulta el avance, las actividades y los detalles de tu proyecto con D/S Studio."
                : "Review your project's progress, activities and details with D/S Studio."}
            </p>
          </header>

          <section
            id="project"
            className="scroll-mt-24 overflow-hidden rounded-[22px] bg-gradient-to-br from-[#080D16] via-[#122039] to-[#123B6B] p-6 text-white shadow-lg sm:p-8"
          >
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(230px,0.38fr)] lg:items-center">
              <div className="flex min-w-0 items-start gap-5">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-2 text-xl font-black text-blue-700 sm:h-28 sm:w-28">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={businessName || projectName}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    initials(businessName || projectName)
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                    {es ? "Proyecto" : "Project"}
                  </p>

                  <h2 className="mt-1 text-xl font-bold sm:text-3xl">
                    {projectName}
                  </h2>

                  <p className="mt-3 text-sm leading-6 text-slate-300">
                    {project?.description?.trim() ||
                      (es
                        ? "Descripción pendiente de registrar."
                        : "Project description not available yet.")}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-white/20 pt-5 text-sm lg:border-l lg:border-t-0 lg:py-2 lg:pl-8">
                <span className="inline-flex rounded-full bg-green-500/20 px-3 py-1 font-semibold text-green-300">
                  ● {statusText}
                </span>

                <p>
                  ▦ &nbsp;{es ? "Inicio" : "Start"}:{" "}
                  <strong>
                    {dateLabel(project?.starts_on, lang)}
                  </strong>
                </p>

                <p>
                  ▦ &nbsp;{es ? "Entrega" : "Delivery"}:{" "}
                  <strong>
                    {dateLabel(project?.due_on, lang)}
                  </strong>
                </p>

                {project?.estimated_weeks != null && (
                  <p>
                    ◷ &nbsp;
                    {es
                      ? "Duración estimada"
                      : "Estimated duration"}
                    :{" "}
                    <strong>
                      {project.estimated_weeks}{" "}
                      {es ? "semanas" : "weeks"}
                    </strong>
                  </p>
                )}

                <p>
                  ▤ &nbsp;
                  {es ? "Precio acordado" : "Agreed price"}:{" "}
                  <strong>
                    {moneyLabel(
                      agreedPrice,
                      currency,
                      lang,
                    )}
                  </strong>
                </p>
              </div>
            </div>
          </section>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className={sectionCard}>
              <p className="text-sm font-semibold">
                {es
                  ? "Progreso del proyecto"
                  : "Project progress"}
              </p>

              <p className="mt-2 text-3xl font-extrabold">
                {percent == null ? "—" : `${percent}%`}
              </p>

              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: `${percent ?? 0}%` }}
                />
              </div>
            </div>

            <div className={sectionCard}>
              <p className={muted}>
                {es ? "Fecha de entrega" : "Delivery date"}
              </p>

              <p className="mt-3 text-lg font-bold">
                {dateLabel(project?.due_on, lang)}
              </p>
            </div>

            <div className={sectionCard}>
              <p className={muted}>
                {es ? "Estado" : "Status"}
              </p>

              <p className="mt-3 text-lg font-bold">
                {statusText}
              </p>
            </div>

            <div className={sectionCard}>
              <p className={muted}>
                {es
                  ? "Miembros visibles"
                  : "Visible members"}
              </p>

              <p className="mt-3 text-3xl font-bold">
                {displayedMembers.length || "—"}
              </p>
            </div>
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <section id="finance" className={sectionCard}>
              <h2 className="text-lg font-bold">
                ▥ &nbsp;
                {es
                  ? "Resumen financiero"
                  : "Financial summary"}
              </h2>

              <div className="mt-4 space-y-3 text-sm">
                {[
                  [
                    es
                      ? "Contrato firmado"
                      : "Signed contract",
                    moneyLabel(
                      agreedPrice,
                      currency,
                      lang,
                    ),
                  ],
                  [
                    es
                      ? `Adiciones vigentes (${activeCharges.length})`
                      : `Active additions (${activeCharges.length})`,
                    charges == null
                      ? "—"
                      : moneyLabel(
                          additionsTotal,
                          currency,
                          lang,
                        ),
                  ],
                  [
                    es
                      ? "Pagos recibidos"
                      : "Payments received",
                    moneyLabel(
                      receivedAmount,
                      currency,
                      lang,
                    ),
                  ],
                  [
                    es
                      ? "Saldo contractual (sin adiciones)"
                      : "Contract balance (excluding additions)",
                    agreedPrice == null ||
                    receivedAmount == null
                      ? "—"
                      : moneyLabel(
                          agreedPrice - receivedAmount,
                          currency,
                          lang,
                        ),
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-3 border-b border-slate-100 pb-2 dark:border-white/10"
                  >
                    <span className={muted}>
                      {label}
                    </span>

                    <strong className="text-right">
                      {value}
                    </strong>
                  </div>
                ))}
              </div>

              <h3 className="mt-5 font-semibold">
                {es
                  ? "Detalle de adiciones"
                  : "Additional charges"}
              </h3>

              {charges == null ? (
                <p className={`mt-2 text-sm ${muted}`}>
                  {es
                    ? "Información no disponible para esta cuenta."
                    : "Information unavailable for this account."}
                </p>
              ) : charges.length === 0 ? (
                <p className={`mt-2 text-sm ${muted}`}>
                  {es
                    ? "Sin adiciones registradas."
                    : "No additional charges."}
                </p>
              ) : (
                <div className="mt-3 max-h-80 space-y-3 overflow-y-auto">
                  {charges.map((charge) => (
                    <div
                      key={charge.id}
                      className="rounded-xl border border-slate-200 p-3 text-sm dark:border-white/10"
                    >
                      <div className="flex justify-between gap-3">
                        <strong>
                          {charge.description}
                        </strong>

                        <span
                          className={
                            charge.status === "voided"
                              ? "line-through opacity-60"
                              : "font-semibold"
                          }
                        >
                          {moneyLabel(
                            Number(charge.amount),
                            currency,
                            lang,
                          )}
                        </span>
                      </div>

                      <p className={`mt-1 text-xs ${muted}`}>
                        {dateLabel(
                          charge.created_at,
                          lang,
                        )}{" "}
                        ·{" "}
                        {charge.status === "voided"
                          ? es
                            ? "Anulada"
                            : "Voided"
                          : es
                            ? "Vigente"
                            : "Active"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section id="members" className={sectionCard}>
              <h2 className="text-lg font-bold">
                ♙ &nbsp;
                {es
                  ? "Miembros del proyecto"
                  : "Project members"}
              </h2>

              <div className="mt-4 max-h-72 space-y-3 overflow-y-auto">
                {displayedMembers.length ? (
                  displayedMembers.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center gap-3"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-200">
                        {initials(member.name)}
                      </span>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {member.name || "—"}
                        </p>

                        <p className={`text-xs ${muted}`}>
                          {member.role === "studio"
                            ? es
                              ? "Estudio"
                              : "Studio"
                            : es
                              ? "Cliente"
                              : "Client"}

                          {member.id === currentUserId
                            ? es
                              ? " · Tú"
                              : " · You"
                            : ""}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className={`text-sm ${muted}`}>
                    {es
                      ? "No se pudieron cargar los miembros."
                      : "Members could not be loaded."}
                  </p>
                )}
              </div>
            </section>

            <section id="hours" className={sectionCard}>
              <h2 className="text-lg font-bold">
                ◷ &nbsp;{es ? "Horas" : "Hours"}
              </h2>

              <p className="mt-4 text-3xl font-bold">
                {reportedHours == null
                  ? "—"
                  : `${reportedHours.toLocaleString()} h`}
              </p>

              <p className={`mt-2 text-sm ${muted}`}>
                {es
                  ? "Tiempo autorizado para consulta del cliente."
                  : "Time approved for client viewing."}
              </p>
            </section>

            <section
              id="tasks"
              className="min-w-0 scroll-mt-24 lg:col-span-2 xl:col-span-3"
            >
              <TasksView
                data={{
                  lang,
                  es,
                  projectId,
                  projectName,
                  canManage: false,
                  tasks: (tasks ?? []).map((task) => ({
                    id: task.id,
                    title: task.title,
                    description: task.description ?? null,
                    status: task.status,
                    assigned_to: task.assigned_to ?? null,
                    due_on: task.due_on ?? null,
                    completed_at: task.completed_at ?? null,
                    completed_by: task.completed_by ?? null,
                  })),
                  members: members
                    .filter(
                      (member) => member.role === "studio",
                    )
                    .map((member) => ({
                      id: member.id,
                      full_name: member.name,
                    })),
                  loadError:
                    tasksError ??
                    (tasks === null
                      ? es
                        ? "No se pudieron consultar las tareas."
                        : "Unable to load tasks."
                      : null),
                }}
              />
            </section>

            <section
              id="meetings"
              className={`${sectionCard} lg:col-span-2 xl:col-span-3`}
            >
              {meetingsContent ?? (
                <>
                  <h2 className="text-lg font-bold">
                    ▦ &nbsp;
                    {es ? "Reuniones" : "Meetings"}
                  </h2>

                  <p className={`mt-3 text-sm ${muted}`}>
                    {meetingsError ||
                      (es
                        ? "Reuniones no disponibles."
                        : "Meetings unavailable.")}
                  </p>
                </>
              )}
            </section>

            <div
              className={`${sectionCard} flex flex-col justify-center gap-4 opacity-60`}
            >
              <div>
                <h2 className="text-lg font-bold">
                  ♧ &nbsp;
                  {es ? "Pagos" : "Payments"} 🔒
                </h2>

                <p className={`mt-1 text-sm ${muted}`}>
                  {es
                    ? "Próximamente"
                    : "Coming soon"}
                </p>
              </div>

              <div className="border-t border-slate-200 pt-4 dark:border-white/10">
                <h2 className="text-lg font-bold">
                  ▤ &nbsp;
                  {es ? "Contratos" : "Contracts"} 🔒
                </h2>

                <p className={`mt-1 text-sm ${muted}`}>
                  {es
                    ? "Próximamente"
                    : "Coming soon"}
                </p>
              </div>
            </div>
          </div>

          <p className="pb-5 text-center text-xs text-slate-400">
            D/S Studio · {projectId.slice(0, 8)}
          </p>
        </div>
      </main>
    </div>
  );
}
