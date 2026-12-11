"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { createPortal } from "react-dom";

import {
  usePathname,
  useRouter,
} from "next/navigation";

import {
  Bell,
  CalendarDays,
  ClipboardList,
  Clock3,
  Wallet,
  Users,
  PackageCheck,
  Building2,
  FolderKanban,
  CheckCheck,
  RefreshCw,
  Settings,
  X,
} from "lucide-react";

import {
  loadNotifications,
  loadUnreadNotificationCount,
  mutateNotification,
} from "@/backend/notifications/actions";

import type {
  Notification,
  NotificationCursor,
  NotificationFilter,
  NotificationMutation,
} from "@/backend/notifications/types";

export type {
  Notification,
} from "@/backend/notifications/types";

type Props = {
  lang: string;
  notifications?: Notification[];
  projectId?: string;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REFRESH_INTERVAL = 15_000;

function getProjectId(
  pathname: string,
): string | undefined {
  const parts = pathname.split("/");

  const index = parts.indexOf("projects");

  if (index === -1) {
    return undefined;
  }

  const candidate = parts[index + 1];

  return candidate && UUID_RE.test(candidate)
    ? candidate
    : undefined;
}

function getCategory(item: Notification) {
  const entity = item.entity_type.toLowerCase();

  const event = item.event_type.toLowerCase();

  if (
    entity.includes("meeting") ||
    event.startsWith("meeting")
  ) {
    return "meeting";
  }

  if (
    entity.includes("task") ||
    event.startsWith("task")
  ) {
    return "task";
  }

  if (
    entity.includes("payment") ||
    entity.includes("service") ||
    event.startsWith("payment") ||
    event.startsWith("project_service") || event.startsWith("finance.") || event.startsWith("service.")
  ) {
    return "finance";
  }

  if (
    entity.includes("time_entry") ||
    event.startsWith("time_entry")
  ) {
    return "time";
  }

  if (
    entity.includes("delivery") ||
    event.startsWith("delivery")
  ) {
    return "delivery";
  }

  if (
    entity.includes("member") ||
    entity.includes("profile") ||
    event.startsWith("member") ||
    event.startsWith("project_member")
  ) {
    return "member";
  }

  if (
    entity.includes("company") ||
    event.startsWith("company")
  ) {
    return "company";
  }

  return "project";
}

function NotificationIcon({
  item,
}: {
  item: Notification;
}) {
  const category = getCategory(item);

  const icons = {
    meeting: CalendarDays,
    task: ClipboardList,
    finance: Wallet,
    time: Clock3,
    delivery: PackageCheck,
    member: Users,
    company: Building2,
    project: FolderKanban,
  };

  const Icon = icons[category];

  return <Icon size={20} aria-hidden="true" />;
}

function getMetadataText(
  item: Notification,
  keys: string[],
): string {
  const metadata = item.metadata;

  if (
    !metadata ||
    typeof metadata !== "object" ||
    Array.isArray(metadata)
  ) {
    return "";
  }

  for (const key of keys) {
    const value = metadata[key];

    if (
      typeof value === "string" &&
      value.trim()
    ) {
      return value;
    }
  }

  return "";
}

const eventCopy: Record<string, [string, string, string, string]> = {
  "company.updated": [
    "Empresa actualizada",
    "Company updated",
    "actualizó la información de la empresa",
    "updated company information"
  ],
  "profile.updated": [
    "Perfil actualizado",
    "Profile updated",
    "actualizó su perfil",
    "updated their profile"
  ],
  "project.created": [
    "Nuevo proyecto",
    "New project",
    "creó el proyecto",
    "created the project"
  ],
  "project.updated": [
    "Proyecto actualizado",
    "Project updated",
    "actualizó el proyecto",
    "updated the project"
  ],
  "project.status_changed": [
    "Estado del proyecto actualizado",
    "Project status updated",
    "cambió el estado del proyecto",
    "changed the project status"
  ],
  "project.completed": [
    "Proyecto completado",
    "Project completed",
    "completó el proyecto",
    "completed the project"
  ],
  "project.progress_updated": [
    "Progreso actualizado",
    "Progress updated",
    "actualizó el progreso del proyecto",
    "updated project progress"
  ],
  "member.assigned": [
    "Nuevo miembro",
    "New member",
    "incorporó un miembro",
    "added a member"
  ],
  "member.reactivated": [
    "Acceso reactivado",
    "Access restored",
    "reactivó un acceso",
    "restored access"
  ],
  "member.revoked": [
    "Acceso revocado",
    "Access revoked",
    "revocó un acceso",
    "revoked access"
  ],
  "member.invited": [
    "Invitación al proyecto",
    "Project invitation",
    "invitó a un miembro",
    "invited a member"
  ],
  "member.permissions_changed": [
    "Permisos actualizados",
    "Permissions updated",
    "actualizó permisos",
    "updated permissions"
  ],
  "task.created": [
    "Nueva tarea",
    "New task",
    "creó una tarea",
    "created a task"
  ],
  "task.updated": [
    "Tarea actualizada",
    "Task updated",
    "actualizó una tarea",
    "updated a task"
  ],
  "task.assigned": [
    "Tarea asignada",
    "Task assigned",
    "asignó una tarea",
    "assigned a task"
  ],
  "task.reassigned": [
    "Tarea reasignada",
    "Task reassigned",
    "reasignó una tarea",
    "reassigned a task"
  ],
  "task.unassigned": [
    "Asignación eliminada",
    "Task unassigned",
    "eliminó una asignación",
    "removed an assignment"
  ],
  "task.status_changed": [
    "Estado de tarea actualizado",
    "Task status updated",
    "cambió el estado de una tarea",
    "changed a task status"
  ],
  "task.priority_changed": [
    "Prioridad actualizada",
    "Priority updated",
    "cambió la prioridad de una tarea",
    "changed a task priority"
  ],
  "task.completed": [
    "Tarea completada",
    "Task completed",
    "completó una tarea",
    "completed a task"
  ],
  "task.deleted": [
    "Tarea eliminada",
    "Task deleted",
    "eliminó una tarea",
    "deleted a task"
  ],
  "time_entry.recorded": [
    "Horas registradas",
    "Hours recorded",
    "registró horas",
    "recorded hours"
  ],
  "time_entry.updated": [
    "Horas actualizadas",
    "Hours updated",
    "actualizó un registro de horas",
    "updated a time entry"
  ],
  "time_entry.deleted": [
    "Horas eliminadas",
    "Hours deleted",
    "eliminó un registro de horas",
    "deleted a time entry"
  ],
  "delivery.created": [
    "Nueva entrega",
    "New delivery",
    "creó una entrega",
    "created a delivery"
  ],
  "delivery.updated": [
    "Entrega actualizada",
    "Delivery updated",
    "actualizó una entrega",
    "updated a delivery"
  ],
  "delivery.scheduled": [
    "Entrega programada",
    "Delivery scheduled",
    "programó una entrega",
    "scheduled a delivery"
  ],
  "delivery.rescheduled": [
    "Entrega reprogramada",
    "Delivery rescheduled",
    "reprogramó una entrega",
    "rescheduled a delivery"
  ],
  "delivery.delivered": [
    "Entrega realizada",
    "Delivery completed",
    "registró una entrega realizada",
    "recorded a completed delivery"
  ],
  "delivery.cancelled": [
    "Entrega cancelada",
    "Delivery cancelled",
    "canceló una entrega",
    "cancelled a delivery"
  ],
  "delivery.closed_corrected": [
    "Entrega cerrada corregida",
    "Closed delivery corrected",
    "corrigió una entrega cerrada",
    "corrected a closed delivery"
  ],
  "delivery.approved": [
    "Entrega aprobada",
    "Delivery approved",
    "aprobó una entrega",
    "approved a delivery"
  ],
  "delivery.rejected": [
    "Entrega rechazada",
    "Delivery rejected",
    "rechazó una entrega",
    "rejected a delivery"
  ],
  "meeting.created": [
    "Nueva propuesta de reunión",
    "New meeting proposal",
    "propuso una reunión",
    "proposed a meeting"
  ],
  "meeting.updated": [
    "Propuesta actualizada",
    "Proposal updated",
    "actualizó una propuesta",
    "updated a proposal"
  ],
  "meeting.confirmed": [
    "Reunión confirmada",
    "Meeting confirmed",
    "confirmó una reunión",
    "confirmed a meeting"
  ],
  "meeting.rejected": [
    "Reunión rechazada",
    "Meeting rejected",
    "rechazó una propuesta",
    "rejected a proposal"
  ],
  "meeting.withdrawn": [
    "Propuesta retirada",
    "Proposal withdrawn",
    "retiró una propuesta",
    "withdrew a proposal"
  ],
  "meeting.reschedule_requested": [
    "Solicitud de reprogramación",
    "Reschedule request",
    "solicitó reprogramar una reunión",
    "requested a meeting reschedule"
  ],
  "meeting.cancellation_requested": [
    "Solicitud de cancelación",
    "Cancellation request",
    "solicitó cancelar una reunión",
    "requested a meeting cancellation"
  ],
  "meeting.rescheduled": [
    "Reunión reprogramada",
    "Meeting rescheduled",
    "confirmó una reprogramación",
    "confirmed a reschedule"
  ],
  "meeting.cancelled": [
    "Reunión cancelada",
    "Meeting cancelled",
    "canceló una reunión",
    "cancelled a meeting"
  ],
  "meeting.change_rejected": [
    "Cambio rechazado",
    "Change rejected",
    "rechazó un cambio de reunión",
    "rejected a meeting change"
  ],
  "meeting.change_withdrawn": [
    "Solicitud retirada",
    "Request withdrawn",
    "retiró una solicitud de cambio",
    "withdrew a change request"
  ],
  "meeting.reminder": [
    "Recordatorio de reunión",
    "Meeting reminder",
    "generó un recordatorio de reunión",
    "generated a meeting reminder"
  ],
  "meeting.completed": [
    "Reunión realizada",
    "Meeting completed",
    "registró una reunión realizada",
    "recorded a completed meeting"
  ],
  "meeting.no_show": [
    "Reunión no realizada",
    "Meeting not held",
    "registró una reunión no realizada",
    "recorded a meeting not held"
  ],
  "meeting.outcome_corrected": [
    "Resultado corregido",
    "Outcome corrected",
    "corrigió el resultado de una reunión",
    "corrected a meeting outcome"
  ],
  "meeting.analyzed": [
    "Reunión analizada",
    "Meeting analyzed",
    "actualizó el análisis de una reunión",
    "updated a meeting analysis"
  ],
  "service.created": [
    "Nuevo servicio",
    "New service",
    "incorporó un servicio",
    "added a service"
  ],
  "service.updated": [
    "Servicio actualizado",
    "Service updated",
    "actualizó un servicio",
    "updated a service"
  ],
  "service.cancelled": [
    "Servicio cancelado",
    "Service cancelled",
    "canceló un servicio",
    "cancelled a service"
  ],
  "service.reactivated": [
    "Servicio reactivado",
    "Service restored",
    "reactivó un servicio",
    "restored a service"
  ],
  "service.cancelled_updated": [
    "Servicio cancelado corregido",
    "Cancelled service corrected",
    "corrigió un servicio cancelado",
    "corrected a cancelled service"
  ],
  "payment.recorded": [
    "Pago registrado",
    "Payment recorded",
    "registró un pago",
    "recorded a payment"
  ],
  "payment.updated": [
    "Pago actualizado",
    "Payment updated",
    "actualizó un pago",
    "updated a payment"
  ],
  "payment.voided": [
    "Pago anulado",
    "Payment voided",
    "anuló un pago",
    "voided a payment"
  ],
  "payment.restored": [
    "Pago restaurado",
    "Payment restored",
    "restauró un pago",
    "restored a payment"
  ],
  "payment.voided_updated": [
    "Pago anulado corregido",
    "Voided payment corrected",
    "corrigió un pago anulado",
    "corrected a voided payment"
  ],
  "finance.fully_paid": [
    "Proyecto pagado",
    "Project fully paid",
    "registró la liquidación del proyecto",
    "recorded full project payment"
  ],
  "finance.credit_generated": [
    "Saldo a favor generado",
    "Credit balance generated",
    "generó un saldo a favor",
    "generated a credit balance"
  ]
};
function getContent(item: Notification, es: boolean) {
  const copy = eventCopy[item.event_type];
  const actor = item.actor_name || (es ? "El sistema o un miembro del proyecto" : "The system or a project member");
  const name = getMetadataText(item, ["title", "name", "task_title", "meeting_title", "delivery_title", "service_name"]);
  const metadata = item.metadata;
  const m = metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata : {};
  const amount = item.event_type === "finance.credit_generated" ? m.credit_amount : item.event_type === "finance.fully_paid" ? m.agreed_amount : m.amount;
  const currency = m.currency;
  let detail = name ? ` · ${name}` : "";
  if (typeof currency === "string" && /^[A-Z]{3}$/.test(currency) && (typeof amount === "number" || (typeof amount === "string" && /^\d+(\.\d+)?$/.test(amount))) && Number.isFinite(Number(amount))) {
    detail += ` · ${new Intl.NumberFormat(es ? "es-CO" : "en-CA", { style: "currency", currency, currencyDisplay: "code" }).format(Number(amount))}`;
  }
  if (item.event_type === "project.progress_updated" && typeof m.new_percentage === "number") detail += ` · ${m.new_percentage}%`;
  return { title: copy?.[es ? 0 : 1] ?? (es ? "Actividad del proyecto" : "Project activity"), description: `${actor} ${copy?.[es ? 2 : 3] ?? (es ? "registró una actualización" : "recorded an update")}${detail}.` };
}

function getDestination(
  item: Notification,
  lang: string,
): string {
  const locale = lang === "es" ? "es" : "en";

  if (!UUID_RE.test(item.project_id)) {
    return `/${locale}/portal/dashboard`;
  }

  const base =
    `/${locale}/portal/projects/${item.project_id}`;

  switch (getCategory(item)) {
    case "meeting":
      return `${base}/meetings`;

    case "task":
      return `${base}/tasks`;

    case "finance":
      return `${base}/payments`;

    case "time":
      return `${base}/hours`;

    case "member":
      return `${base}/members`;
    case "delivery":
      return `${base}/deliveries`;

    default:
      return base;
  }
}

function dateKey(value: string) {
  const date = new Date(value);

  return [
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ].join("-");
}

function groupLabel(
  value: string,
  es: boolean,
) {
  const today = new Date();

  const yesterday = new Date(today);

  yesterday.setDate(
    today.getDate() - 1,
  );

  if (
    dateKey(value) ===
    dateKey(today.toISOString())
  ) {
    return es ? "Hoy" : "Today";
  }

  if (
    dateKey(value) ===
    dateKey(yesterday.toISOString())
  ) {
    return es ? "Ayer" : "Yesterday";
  }

  return new Date(value).toLocaleDateString(
    es ? "es-CO" : "en-CA",
    {
      day: "numeric",
      month: "long",
      year: "numeric",
    },
  );
}

const buttonClass =
  "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/20 dark:hover:bg-white/10";

export default function NotificationBell({
  lang,
  notifications = [],
  projectId,
}: Props) {
  const pathname = usePathname();

  const router = useRouter();

  const es = lang === "es";

  const locale = es ? "es" : "en";

  const currentProjectId = projectId ?? getProjectId(pathname);
  const [globalScope, setGlobalScope] = useState(false);
  const scopeProjectId = globalScope ? undefined : currentProjectId;

  const titleId = useId();

  const triggerRef =
    useRef<HTMLButtonElement>(null);

  const dialogRef =
    useRef<HTMLElement>(null);

  const closeRef =
    useRef<HTMLButtonElement>(null);

  const requestVersion = useRef(0);

  const countVersion = useRef(0);

  const busyRef = useRef(false);

  const [mounted, setMounted] =
    useState(false);

  const [open, setOpen] =
    useState(false);

  const [tab, setTab] =
    useState<NotificationFilter>("all");

  const [items, setItems] =
    useState<Notification[]>(notifications);

  const [unreadCount, setUnreadCount] =
    useState<number | null>(null);

  const [cursor, setCursor] =
    useState<NotificationCursor | null>(null);

  const [loading, setLoading] =
    useState(false);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState("");

  const [expanded, setExpanded] = useState(false);
  const [loaded, setLoaded] =
    useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const refreshCount = useCallback(
    async () => {
      if (busyRef.current) return;

      const version = ++countVersion.current;

      try {
        const result =
          await loadUnreadNotificationCount(
            scopeProjectId,
            locale,
          );

        if (
          version !== countVersion.current
        ) {
          return;
        }

        if (result.ok) {
          setUnreadCount(result.value);
        } else {
          setUnreadCount(null);
        }
      } catch {
        if (
          version === countVersion.current
        ) {
          setUnreadCount(null);
        }
      }
    },
    [scopeProjectId, locale],
  );

  useEffect(() => {
    void refreshCount();

    function refreshIfVisible() {
      if (
        document.visibilityState === "visible"
      ) {
        void refreshCount();
      }
    }

    const interval = window.setInterval(
      refreshIfVisible,
      REFRESH_INTERVAL,
    );

    window.addEventListener(
      "focus",
      refreshIfVisible,
    );

    document.addEventListener(
      "visibilitychange",
      refreshIfVisible,
    );

    return () => {
      countVersion.current++;

      window.clearInterval(interval);

      window.removeEventListener(
        "focus",
        refreshIfVisible,
      );

      document.removeEventListener(
        "visibilitychange",
        refreshIfVisible,
      );
    };
  }, [refreshCount]);

  const fetchPage = useCallback(
    async (
      filter: NotificationFilter,
      nextCursor?: NotificationCursor,
      silent = false,
    ) => {
      const version =
        ++requestVersion.current;

      countVersion.current++;

      if (!silent) setLoading(true);
      setError("");

      if (!nextCursor && !silent) {
        setExpanded(false);
        setItems([]);
        setCursor(null);
        setLoaded(false);
      }

      try {
        const result =
          await loadNotifications(
            {
              projectId: scopeProjectId,
              filter,
              cursor: nextCursor,
            },
            locale,
          );

        if (
          version !== requestVersion.current
        ) {
          return;
        }

        if (!result.ok) {
          setError(result.error);
          return;
        }

        const page = result.value;

        setItems((current) => {
          if (!nextCursor) {
            return page.items;
          }

          const existing = new Set(
            current.map(
              (item) =>
                item.notification_id,
            ),
          );

          return [
            ...current,

            ...page.items.filter(
              (item) =>
                !existing.has(
                  item.notification_id,
                ),
            ),
          ];
        });

        countVersion.current++;

        setUnreadCount(
          page.unreadCount,
        );

        setCursor(
          page.nextCursor,
        );

        if (nextCursor) setExpanded(true);
        setLoaded(true);
      } catch {
        if (
          version === requestVersion.current
        ) {
          setError(
            es
              ? "No se pudieron cargar las notificaciones."
              : "Unable to load notifications.",
          );
        }
      } finally {
        if (
          version === requestVersion.current
        ) {
          setLoading(false);
        }
      }
    },
    [
      scopeProjectId,
      locale,
      es,
    ],
  );

  useEffect(() => {
    if (!open) return;

    void fetchPage(tab);

    return () => {
      requestVersion.current++;
    };
  }, [open, tab, fetchPage]);

  useEffect(() => {
    if (!open || expanded || loading || busy) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !busyRef.current) void fetchPage(tab, undefined, true);
    }, REFRESH_INTERVAL);
    return () => window.clearInterval(timer);
  }, [open, expanded, loading, busy, fetchPage, tab]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow =
      "hidden";

    closeRef.current?.focus();

    function onKeyDown(
      event: KeyboardEvent,
    ) {
      if (
        event.key === "Escape" &&
        !busyRef.current
      ) {
        setOpen(false);
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const elements =
        dialogRef.current?.querySelectorAll<
          HTMLElement
        >(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex="0"]',
        );

      if (
        !elements ||
        elements.length === 0
      ) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }

      const first = elements[0];

      const last =
        elements[elements.length - 1];

      if (
        event.shiftKey &&
        document.activeElement === first
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener(
      "keydown",
      onKeyDown,
    );

    return () => {
      document.body.style.overflow =
        previousOverflow;

      window.removeEventListener(
        "keydown",
        onKeyDown,
      );

      triggerRef.current?.focus();
    };
  }, [open]);

  function closePanel() {
    if (busyRef.current) return;

    requestVersion.current++;

    setOpen(false);
    setLoading(false);
  }

  async function handleMutation(
    mutation: NotificationMutation,
    destination?: string,
  ) {
    if (
      busyRef.current ||
      loading
    ) {
      return;
    }

    busyRef.current = true;

    countVersion.current++;

    setBusy(true);
    setError("");

    try {
      const result =
        await mutateNotification(
          mutation,
          locale,
        );

      if (!result.ok) {
        setError(result.error);
        return;
      }

      if (destination) {
        requestVersion.current++;

        setOpen(false);

        router.push(destination);

        return;
      }

      await fetchPage(tab);
    } catch {
      setError(
        es
          ? "No se pudo actualizar la notificación."
          : "Unable to update the notification.",
      );
    } finally {
      busyRef.current = false;
      setBusy(false);

      void refreshCount();
    }
  }

  function handleOpenItem(
    item: Notification,
  ) {
    if (
      busyRef.current ||
      loading
    ) {
      return;
    }

    const destination =
      getDestination(item, locale);

    if (item.is_read) {
      closePanel();
      router.push(destination);
      return;
    }

    void handleMutation(
      {
        type: "read",
        notificationId:
          item.notification_id,
      },
      destination,
    );
  }

  const groups: {
    key: string;
    label: string;
    items: Notification[];
  }[] = [];

  for (const item of items) {
    const key = dateKey(
      item.created_at,
    );

    const last =
      groups[groups.length - 1];

    if (last?.key === key) {
      last.items.push(item);
    } else {
      groups.push({
        key,
        label: groupLabel(
          item.created_at,
          es,
        ),
        items: [item],
      });
    }
  }

  const disabled = busy || loading;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setError("");
          setTab("all");
          setOpen(true);
        }}
        aria-label={
          es
            ? `Notificaciones${
                unreadCount !== null
                  ? `: ${unreadCount} sin leer`
                  : ""
              }`
            : `Notifications${
                unreadCount !== null
                  ? `: ${unreadCount} unread`
                  : ""
              }`
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative flex h-11 min-w-11 items-center justify-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 lg:w-full lg:justify-start"
      >
        <Bell
          size={21}
          aria-hidden="true"
        />

        <span className="hidden lg:inline">
          {es
            ? "Notificaciones"
            : "Notifications"}
        </span>

        {unreadCount !== null &&
          unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-semibold text-white lg:static lg:ml-auto">
              {unreadCount > 99
                ? "99+"
                : unreadCount}
            </span>
          )}
      </button>

      {mounted &&
        open &&
        createPortal(
          <div className="fixed inset-0 z-[200]">
            <div
              aria-hidden="true"
              onClick={closePanel}
              className="absolute inset-0 bg-slate-950/30 dark:bg-black/60"
            />

            <section
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-white text-slate-900 shadow-2xl dark:border-white/10 dark:bg-[#171C28] dark:text-white sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[min(760px,calc(100dvh-48px))] sm:w-[min(460px,calc(100vw-32px))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:border-slate-200"
            >
              {/* HEADER */}

              <header className="shrink-0 px-6 pb-4 pt-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2
                      id={titleId}
                      className="text-lg font-semibold tracking-tight"
                    >
                      {es
                        ? "Notificaciones"
                        : "Notifications"}
                    </h2>

                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {scopeProjectId
                        ? es
                          ? "Actividad de este proyecto"
                          : "Activity for this project"
                        : es
                          ? "Actividad de todos tus proyectos"
                          : "Activity across your projects"}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button type="button" disabled={busy} aria-label={es ? "Preferencias de comunicación" : "Communication preferences"} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/10" onClick={() => { closePanel(); router.push(`/${locale}/portal/profile`); }}><Settings size={17} /></button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        void fetchPage(tab)
                      }
                      aria-label={
                        es
                          ? "Actualizar"
                          : "Refresh"
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-white/10"
                    >
                      <RefreshCw
                        size={17}
                        className={
                          loading
                            ? "animate-spin"
                            : ""
                        }
                      />
                    </button>

                    <button
                      ref={closeRef}
                      type="button"
                      disabled={busy}
                      onClick={closePanel}
                      aria-label={
                        es ? "Cerrar" : "Close"
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-white/10"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                {currentProjectId && <div className="mt-3 flex gap-2">
                  <button type="button" disabled={busy} aria-pressed={!globalScope} className={buttonClass} onClick={() => setGlobalScope(false)}>{es ? "Este proyecto" : "This project"}</button>
                  <button type="button" disabled={busy} aria-pressed={globalScope} className={buttonClass} onClick={() => setGlobalScope(true)}>{es ? "Todos los proyectos" : "All projects"}</button>
                </div>}
                {/* FILTERS */}

                <div className="mt-6 grid grid-cols-3 rounded-lg border border-slate-200 p-0.5 dark:border-white/15">
                  {(
                    [
                      "all",
                      "unread",
                      "read",
                    ] as const
                  ).map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setTab(filter)
                      }
                      aria-pressed={
                        tab === filter
                      }
                      className={`rounded-md px-3 py-2 text-sm transition ${
                        tab === filter
                          ? "bg-slate-100 font-semibold text-slate-900 dark:bg-white/15 dark:text-white"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {filter === "all"
                        ? es
                          ? "Todas"
                          : "All"
                        : filter === "read" ? (es ? "Leídas" : "Read") : `${
                            es
                              ? "Sin leer"
                              : "Unread"
                          }${
                            unreadCount !== null
                              ? ` (${unreadCount})`
                              : ""
                          }`}
                    </button>
                  ))}
                </div>
              </header>

              {error && (
                <p
                  role="alert"
                  className="mx-6 mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/15 dark:text-red-200"
                >
                  {error}
                </p>
              )}

              {/* NOTIFICATION LIST */}

              <div
                aria-busy={loading}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-5"
              >
                {loading &&
                  items.length === 0 && (
                    <div className="flex min-h-52 flex-col items-center justify-center gap-3 text-slate-400">
                      <RefreshCw
                        size={25}
                        className="animate-spin"
                      />

                      <p className="text-sm">
                        {es
                          ? "Cargando notificaciones..."
                          : "Loading notifications..."}
                      </p>
                    </div>
                  )}

                {!loading &&
                  loaded &&
                  items.length === 0 && (
                    <div className="flex min-h-52 flex-col items-center justify-center gap-3 text-center text-slate-400">
                      <Bell size={29} />

                      <p className="text-sm">
                        {tab === "unread"
                          ? es
                            ? "No tienes notificaciones sin leer."
                            : "You have no unread notifications."
                          : tab === "read" ? (es ? "No tienes notificaciones leídas." : "You have no read notifications.") : es
                            ? "No tienes notificaciones."
                            : "You have no notifications."}
                      </p>
                    </div>
                  )}

                {groups.map((group) => (
                  <div
                    key={group.key}
                    className="mb-6"
                  >
                    <h3 className="mb-4 mt-3 text-sm font-medium text-slate-500 dark:text-slate-400">
                      {group.label}
                    </h3>

                    <div className="space-y-4">
                      {group.items.map(
                        (item) => {
                          const content =
                            getContent(
                              item,
                              es,
                            );

                          return (
                            <article
                              key={
                                item.notification_id
                              }
                              className={`flex items-start gap-3 rounded-xl p-3 ${
                                item.is_read
                                  ? ""
                                  : "bg-violet-500/5 dark:bg-violet-500/10"
                              }`}
                            >
                              <div className="relative shrink-0">
                                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-200">
                                  <NotificationIcon
                                    item={item}
                                  />
                                </div>

                                {!item.is_read && (
                                  <span
                                    aria-label={
                                      es
                                        ? "Sin leer"
                                        : "Unread"
                                    }
                                    className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-violet-600 ring-2 ring-white dark:ring-[#171C28]"
                                  />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <h4 className="text-sm font-semibold leading-5">
                                  {content.title}
                                </h4>

                                {item.project_name && (
                                  <p className="mt-1 break-words text-xs font-medium text-blue-600 dark:text-blue-400">
                                    {
                                      [item.company_name, item.project_name].filter(Boolean).join(" · ")
                                    }
                                  </p>
                                )}

                                <p className="mt-1 break-words text-sm leading-6 text-slate-500 dark:text-slate-400">
                                  {
                                    content.description
                                  }
                                </p>

                                <p className="mt-2 text-xs text-slate-400">
                                  {new Date(
                                    item.created_at,
                                  ).toLocaleTimeString(
                                    es
                                      ? "es-CO"
                                      : "en-CA",
                                    {
                                      hour: "numeric",
                                      minute: "2-digit",
                                    },
                                  )}
                                </p>

                                <div className="mt-3 flex flex-wrap items-center gap-3">
                                  <button
                                    type="button"
                                    disabled={
                                      disabled
                                    }
                                    onClick={() =>
                                      handleOpenItem(
                                        item,
                                      )
                                    }
                                    className={
                                      buttonClass
                                    }
                                  >
                                    {es
                                      ? "Ver"
                                      : "View"}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={
                                      disabled
                                    }
                                    onClick={() =>
                                      void handleMutation(
                                        {
                                          type: item.is_read
                                            ? "unread"
                                            : "read",

                                          notificationId:
                                            item.notification_id,
                                        },
                                      )
                                    }
                                    className="text-xs font-medium text-slate-600 transition hover:text-violet-600 disabled:opacity-50 dark:text-slate-300 dark:hover:text-violet-400"
                                  >
                                    {item.is_read
                                      ? es
                                        ? "Marcar como no leída"
                                        : "Mark as unread"
                                      : es
                                        ? "Marcar como leída"
                                        : "Mark as read"}
                                  </button>
                                </div>
                              </div>
                            </article>
                          );
                        },
                      )}
                    </div>
                  </div>
                ))}

                {cursor && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      void fetchPage(
                        tab,
                        cursor,
                      )
                    }
                    className={`${buttonClass} w-full`}
                  >
                    {loading
                      ? es
                        ? "Cargando..."
                        : "Loading..."
                      : es
                        ? "Cargar más"
                        : "Load more"}
                  </button>
                )}
              </div>

              {/* FOOTER */}

              <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-4 dark:border-white/10 dark:bg-[#171C28]">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {unreadCount === null
                    ? es
                      ? "Contador no disponible"
                      : "Count unavailable"
                    : unreadCount === 0
                      ? es
                        ? "Todo al día"
                        : "All caught up"
                      : es
                        ? `${unreadCount} sin leer`
                        : `${unreadCount} unread`}
                </span>

                <button
                  type="button"
                  disabled={
                    disabled ||
                    unreadCount === null ||
                    unreadCount === 0
                  }
                  onClick={() =>
                    void handleMutation({
                      type: "read_all",
                      projectId:
                        scopeProjectId,
                    })
                  }
                  className={buttonClass}
                >
                  <CheckCheck size={16} />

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
          document.body,
        )}
    </>
  );
}
