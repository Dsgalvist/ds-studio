
"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { createClient } from "@/frontend/lib/supabase/client";

type NotificationPayload = {
  project_name?: string;
  actor_name?: string;
  task_title?: string;
  meeting_title?: string;
  assignee_name?: string | null;
  due_on?: string | null;
  status?: string;
  meeting_status?: string;
  proposal_id?: string;
  action_details?: {
    proposal_type?: string;
    result?: string;
  };
};

export type Notification = {
  id: string;
  project_id: string;
  meeting_id?: string | null;
  event_type: string;
  payload: NotificationPayload | null;
  created_at: string;
  read_at: string | null;
};

type Props = {
  lang: string;
  notifications: Notification[];
};

type Tab = "all" | "unread";

const MEETING_EVENTS = new Set([
  "meeting_proposed",
  "reschedule_proposed",
  "cancellation_proposed",
  "proposal_approved",
  "proposal_rejected",
]);

function BellIcon({ size = 21 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </svg>
  );
}

function TaskIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4M17 3v4M3 10h18M8 15h3" />
    </svg>
  );
}

function dateKey(value: string) {
  const d = new Date(value);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function groupLabel(date: string, es: boolean) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (dateKey(date) === dateKey(today.toISOString())) {
    return es ? "Hoy" : "Today";
  }

  if (dateKey(date) === dateKey(yesterday.toISOString())) {
    return es ? "Ayer" : "Yesterday";
  }

  return new Date(date).toLocaleDateString(
    es ? "es-CO" : "en-CA",
    {
      day: "numeric",
      month: "long",
      year: "numeric",
    }
  );
}

function getContent(item: Notification, es: boolean) {
  const p = item.payload ?? {};
  const actor =
    p.actor_name || (es ? "Un miembro del proyecto" : "A project member");
  const project =
    p.project_name || (es ? "el proyecto" : "the project");
  const task = p.task_title || (es ? "una tarea" : "a task");
  const meeting = p.meeting_title || (es ? "una reunión" : "a meeting");

  switch (item.event_type) {
    case "task_created":
      return {
        title: es ? "Nueva tarea" : "New task",
        description: es
          ? `${actor} creó «${task}» en ${project}.`
          : `${actor} created “${task}” in ${project}.`,
      };

    case "task_status_changed":
      return {
        title: es ? "Tarea actualizada" : "Task updated",
        description: es
          ? `${actor} actualizó «${task}»${p.status ? `: ${p.status}` : ""}.`
          : `${actor} updated “${task}”${p.status ? `: ${p.status}` : ""}.`,
      };

    case "task_deleted":
      return {
        title: es ? "Tarea eliminada" : "Task deleted",
        description: es
          ? `${actor} eliminó «${task}» de ${project}.`
          : `${actor} deleted “${task}” from ${project}.`,
      };

    case "meeting_proposed":
      return {
        title: es ? "Nueva propuesta de reunión" : "New meeting proposal",
        description: es
          ? `${actor} propuso «${meeting}» para ${project}.`
          : `${actor} proposed “${meeting}” for ${project}.`,
      };

    case "reschedule_proposed":
      return {
        title: es ? "Cambio de fecha solicitado" : "Reschedule requested",
        description: es
          ? `${actor} solicitó reprogramar «${meeting}».`
          : `${actor} requested to reschedule “${meeting}”.`,
      };

    case "cancellation_proposed":
      return {
        title: es ? "Cancelación solicitada" : "Cancellation requested",
        description: es
          ? `${actor} solicitó cancelar «${meeting}».`
          : `${actor} requested to cancel “${meeting}”.`,
      };

    case "proposal_approved": {
      const type = p.action_details?.proposal_type;
      const title =
        type === "cancel"
          ? es ? "Cancelación aprobada" : "Cancellation approved"
          : type === "reschedule"
          ? es ? "Reprogramación aprobada" : "Reschedule approved"
          : es ? "Reunión confirmada" : "Meeting confirmed";

      return {
        title,
        description: es
          ? `${actor} aprobó la propuesta de «${meeting}».`
          : `${actor} approved the proposal for “${meeting}”.`,
      };
    }

    case "proposal_rejected":
      return {
        title: es ? "Propuesta rechazada" : "Proposal rejected",
        description: es
          ? `${actor} rechazó la propuesta de «${meeting}».`
          : `${actor} rejected the proposal for “${meeting}”.`,
      };

    default:
      return {
        title: es ? "Actualización del proyecto" : "Project update",
        description: es
          ? `Hay una nueva actividad en ${project}.`
          : `There is new activity in ${project}.`,
      };
  }
}

export default function NotificationBell({
  lang,
  notifications,
}: Props) {
  const es = lang === "es";
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("all");
  const [items, setItems] = useState(notifications);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setItems(notifications);
  }, [notifications]);

  useEffect(() => {
    if (!open) return;

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const unread = items.filter((item) => !item.read_at).length;

  const visibleItems = useMemo(() => {
    return [...items]
      .filter((item) => tab === "all" || !item.read_at)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() -
          new Date(a.created_at).getTime()
      );
  }, [items, tab]);

  const groups = useMemo(() => {
    const result: {
      label: string;
      items: Notification[];
    }[] = [];

    for (const item of visibleItems) {
      const label = groupLabel(item.created_at, es);
      const last = result[result.length - 1];

      if (last?.label === label) {
        last.items.push(item);
      } else {
        result.push({ label, items: [item] });
      }
    }

    return result;
  }, [visibleItems, es]);

  async function markRead(id: string): Promise<boolean> {
    const supabase = createClient();

    const { data, error: rpcError } = await supabase.rpc(
      "ds_mark_notification_read",
      { p_notification_id: id }
    );

    if (rpcError || data !== true) {
      return false;
    }

    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, read_at: item.read_at ?? new Date().toISOString() }
          : item
      )
    );

    return true;
  }

  async function handleMarkRead(id: string) {
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      const success = await markRead(id);

      if (!success) {
        setError(
          es
            ? "No se pudo marcar la notificación como leída."
            : "Could not mark the notification as read."
        );
      } else {
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkAllRead() {
    if (busy || unread === 0) return;

    setBusy(true);
    setError("");

    try {
      const pending = items.filter((item) => !item.read_at);
      let failures = 0;

      for (const item of pending) {
        const success = await markRead(item.id);
        if (!success) failures++;
      }

      if (failures > 0) {
        setError(
          es
            ? `No se pudieron marcar ${failures} notificaciones.`
            : `Could not mark ${failures} notifications.`
        );
      }

      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenItem(item: Notification) {
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      if (!item.read_at) {
        const success = await markRead(item.id);

        if (!success) {
          setError(
            es
              ? "No se pudo marcar como leída. Intenta nuevamente."
              : "Could not mark as read. Please retry."
          );
          return;
        }
      }

      const isMeeting = MEETING_EVENTS.has(item.event_type);

      const destination = isMeeting
        ? `/${lang}/portal/projects/${item.project_id}/meetings${
            item.meeting_id
              ? `?meeting=${encodeURIComponent(item.meeting_id)}`
              : ""
          }`
        : `/${lang}/portal/projects/${item.project_id}`;

      setOpen(false);
      router.push(destination);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError("");
          setTab("all");
          setOpen(true);
        }}
        aria-label={es ? "Abrir notificaciones" : "Open notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative flex h-11 min-w-11 items-center justify-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 lg:w-full lg:justify-start"
      >
        <BellIcon />

        <span className="hidden lg:inline">
          {es ? "Notificaciones" : "Notifications"}
        </span>

        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-semibold text-white lg:static lg:ml-auto">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {mounted &&
        open &&
        createPortal(
          <div className="fixed inset-0 z-[200]">
            {/* Backdrop */}
            <button
              type="button"
              aria-label={es ? "Cerrar notificaciones" : "Close notifications"}
              onClick={() => setOpen(false)}
              className="absolute inset-0 bg-slate-950/30 dark:bg-black/60"
            />

            {/* Floating panel */}
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="ds-notifications-title"
              className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-white text-slate-900 shadow-2xl dark:border-white/10 dark:bg-[#171C28] dark:text-white sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[min(760px,calc(100dvh-48px))] sm:w-[min(440px,calc(100vw-32px))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:border-slate-200"
            >
              {/* Header */}
              <header className="shrink-0 px-6 pb-4 pt-6">
                <div className="flex items-center justify-between">
                  <h2
                    id="ds-notifications-title"
                    className="text-lg font-semibold tracking-tight"
                  >
                    {es ? "Notificaciones" : "Notifications"}
                  </h2>

                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label={es ? "Cerrar" : "Close"}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-2xl font-light transition hover:bg-slate-100 dark:hover:bg-white/10"
                  >
                    ×
                  </button>
                </div>

                {/* Tabs */}
                <div className="mt-7 grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 p-0.5 dark:border-white/15">
                  <button
                    type="button"
                    onClick={() => setTab("all")}
                    aria-pressed={tab === "all"}
                    className={`rounded-md px-3 py-2 text-sm transition ${
                      tab === "all"
                        ? "border border-slate-400 bg-slate-100 font-semibold text-slate-900 dark:border-white/30 dark:bg-white/15 dark:text-white"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {es ? "Todas" : "All"}
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab("unread")}
                    aria-pressed={tab === "unread"}
                    className={`rounded-md px-3 py-2 text-sm transition ${
                      tab === "unread"
                        ? "border border-slate-400 bg-slate-100 font-semibold text-slate-900 dark:border-white/30 dark:bg-white/15 dark:text-white"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {es ? "Sin leer" : "Unread"} ({unread})
                  </button>
                </div>
              </header>

              {error && (
                <p
                  role="alert"
                  className="mx-6 mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/15 dark:text-red-200"
                >
                  {error}
                </p>
              )}

              {/* Notification list */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-5">
                {visibleItems.length === 0 ? (
                  <div className="flex h-full min-h-52 flex-col items-center justify-center gap-3 text-center text-slate-400">
                    <BellIcon size={29} />
                    <p className="text-sm">
                      {tab === "unread"
                        ? es
                          ? "No tienes notificaciones sin leer."
                          : "You have no unread notifications."
                        : es
                        ? "No tienes notificaciones."
                        : "You have no notifications."}
                    </p>
                  </div>
                ) : (
                  groups.map((group) => (
                    <div key={group.label} className="mb-6">
                      <h3 className="mb-4 mt-3 text-sm font-medium text-slate-500 dark:text-slate-400">
                        {group.label}
                      </h3>

                      <div className="space-y-6">
                        {group.items.map((item) => {
                          const content = getContent(item, es);
                          const isMeeting = MEETING_EVENTS.has(
                            item.event_type
                          );

                          return (
                            <article
                              key={item.id}
                              className="flex items-start gap-4"
                            >
                              {/* Icon */}
                              <div className="relative shrink-0">
                                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-200">
                                  {isMeeting ? (
                                    <CalendarIcon />
                                  ) : (
                                    <TaskIcon />
                                  )}
                                </div>

                                {!item.read_at && (
                                  <span
                                    className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-violet-600 ring-2 ring-white dark:ring-[#171C28]"
                                    aria-label={
                                      es ? "Sin leer" : "Unread"
                                    }
                                  />
                                )}
                              </div>

                              {/* Content */}
                              <div className="min-w-0 flex-1">
                                <h4 className="text-sm font-semibold leading-5">
                                  {content.title}
                                </h4>

                                <p className="mt-1 break-words text-sm leading-6 text-slate-500 dark:text-slate-400">
                                  {content.description}
                                </p>

                                <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                                  {new Date(
                                    item.created_at
                                  ).toLocaleString(
                                    es ? "es-CO" : "en-CA",
                                    {
                                      hour: "numeric",
                                      minute: "2-digit",
                                    }
                                  )}
                                </p>

                                {/* Actions */}
                                <div className="mt-3 flex flex-wrap items-center gap-3">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleOpenItem(item)
                                    }
                                    className="rounded-md border border-slate-500 px-3 py-1.5 text-xs font-medium text-slate-900 transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/40 dark:text-white dark:hover:bg-white/10"
                                  >
                                    {es ? "Ver" : "View"}
                                  </button>

                                  {!item.read_at && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleMarkRead(item.id)
                                      }
                                      className="text-xs font-medium text-slate-700 transition hover:text-violet-600 disabled:opacity-50 dark:text-slate-300 dark:hover:text-violet-400"
                                    >
                                      {es
                                        ? "Marcar como leída"
                                        : "Mark as read"}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Footer */}
              <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-4 dark:border-white/10 dark:bg-[#171C28]">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {unread === 0
                    ? es
                      ? "Todo al día"
                      : "All caught up"
                    : es
                    ? `${unread} sin leer`
                    : `${unread} unread`}
                </span>

                <button
                  type="button"
                  disabled={busy || unread === 0}
                  onClick={() => void handleMarkAllRead()}
                  className="rounded-lg border border-slate-400 px-4 py-2 text-xs font-semibold transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/40 dark:hover:bg-white/10"
                >
                  {busy
                    ? es
                      ? "Procesando..."
                      : "Processing..."
                    : es
                    ? "Marcar todas como leídas"
                    : "Mark all as read"}
                </button>
              </footer>
            </section>
          </div>,
          document.body
        )}
    </>
  );
}
