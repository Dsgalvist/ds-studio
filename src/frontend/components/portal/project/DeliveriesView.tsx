"use client";

import {
  useActionState,
  useRef,
  startTransition,
  useState,
  type FormEvent,
} from "react";

import { useRouter } from "next/navigation";

import {
  mutateDelivery,
  type DeliveryActionState,
} from "@/backend/deliveries/actions";

import type { Database } from "@/shared/types/database.types";

type Delivery =
  Database["public"]["Functions"]["ds_get_project_deliveries"]["Returns"][number];

type Summary =
  Database["public"]["Functions"]["ds_get_project_delivery_summary"]["Returns"][number];

type DeliveryStatus =
  Database["public"]["Enums"]["delivery_status"];

type Operation =
  | "create"
  | "update"
  | "schedule"
  | "deliver"
  | "cancel"
  | "reopen"
  | "delete";

type Props = {
  lang: string;
  projectId: string;
  canManage: boolean;
  deliveries: Delivery[];
  summary: Summary;
};

type ModalState = {
  operation: Operation;
  delivery?: Delivery;
};

const panel =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#151E2B]";

const field =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-white/10";

const secondary =
  "inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium transition hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/10";

const primary =
  "inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50";

const statusStyles: Record<
  DeliveryStatus,
  string
> = {
  pending:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400",

  scheduled:
    "bg-blue-500/10 text-blue-600 dark:text-blue-400",

  delivered:
    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",

  cancelled:
    "bg-slate-500/10 text-slate-600 dark:text-slate-400",
};

function statusLabel(
  status: DeliveryStatus,
  es: boolean,
) {
  const labels = {
    pending: es ? "Pendiente" : "Pending",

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

  return labels[status];
}

function formatDate(
  value: string | null | undefined,
  lang: string,
) {
  if (!value) return "—";

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat(
    lang === "es" ? "es-CO" : "en-CA",
    {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Edmonton",
    },
  ).format(date);
}

function DeliveryModal({
  lang,
  projectId,
  modal,
  onClose,
}: {
  lang: string;
  projectId: string;
  modal: ModalState;
  onClose: () => void;
}) {
  const es = lang === "es";
  const router = useRouter();

  const t = (spanish: string, english: string) =>
    es ? spanish : english;

  const { operation, delivery } = modal;

  const requiresDetails =
    operation === "create" ||
    operation === "update";

  const [newStatus, setNewStatus] = useState<DeliveryStatus>("scheduled");
  const direct = ["deliver", "cancel", "delete"].includes(operation);
  const requiresSchedule =
    operation === "create" ||
    operation === "schedule" || (operation === "reopen" && newStatus === "scheduled");

  const destructive = operation === "cancel" || operation === "delete";

  const [localDate, setLocalDate] = useState("");
  const [title, setTitle] = useState(delivery?.title ?? "");
  const [description, setDescription] = useState(delivery?.description ?? "");
  const [review, setReview] = useState<FormData | null>(null);
  const busy = useRef(false);
  const [validationError, setValidationError] = useState("");
  const [state, action, pending] = useActionState<DeliveryActionState, FormData>(
    async (previous, formData) => {
      try {
        const result = await mutateDelivery(previous, formData);
        if (result.success) { router.refresh(); onClose(); }
        return result;
      } finally { busy.current = false; }
    }, {}
  );

  const titles: Record<Operation, string> = {
    create: t(
      "Nueva entrega",
      "New delivery",
    ),

    update: t(
      "Editar entrega",
      "Edit delivery",
    ),

    schedule: t(
      delivery?.status === "scheduled" ? "Reprogramar entrega" : "Programar entrega",
      delivery?.status === "scheduled" ? "Reschedule delivery" : "Schedule delivery",
    ),

    deliver: t(
      "Confirmar entrega",
      "Confirm delivery",
    ),

    reopen: t("Editar estado", "Edit status"),
    delete: t("Eliminar entrega", "Delete delivery"),
    cancel: t(
      "Cancelar entrega",
      "Cancel delivery",
    ),
  };

  function validateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || pending) return;
    setValidationError("");
    if (review) {
      busy.current = true;
      startTransition(() => action(review));
      return;
    }
    const payload = new FormData(event.currentTarget);
    if (direct) {
      busy.current = true;
      startTransition(() => action(payload));
      return;
    }
    if (requiresDetails && !title.trim()) {
      setValidationError(t("Introduce un título.", "Enter a title.")); return;
    }
    if (requiresSchedule && (localDate || operation !== "create")) {
      const date = new Date(localDate);
      if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
        setValidationError(t("La fecha debe ser futura.", "The date must be in the future.")); return;
      }
      payload.set("scheduledAt", date.toISOString());
    }
    setReview(payload);
  }
  const previewDate = review?.get("scheduledAt") as string | null;
  const reviewTitle = operation === "reopen" ? t("Confirmar cambio de estado", "Confirm status change") : operation === "create" ? t("Confirmar creación", "Confirm creation") : operation === "update" ? t("Confirmar cambios", "Confirm changes") : operation === "schedule" ? (delivery?.status === "scheduled" ? t("Confirmar reprogramación", "Confirm rescheduling") : t("Confirmar programación", "Confirm scheduling")) : titles[operation];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !pending
        ) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="delivery-modal-title"
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#151E2B]"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2
            id="delivery-modal-title"
            className="text-lg font-semibold"
          >
            {review ? reviewTitle : titles[operation]}
          </h2>

          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            aria-label={t("Cerrar", "Close")}
            className="rounded-lg px-3 py-2 text-lg hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-white/10"
          >
            ×
          </button>
        </div>

        <form
          onSubmit={validateSubmit}
          className="space-y-4"
        >
          <input
            type="hidden"
            name="lang"
            value={lang}
          />

          <input
            type="hidden"
            name="projectId"
            value={projectId}
          />

          <input
            type="hidden"
            name="operation"
            value={operation}
          />

          <input
            type="hidden"
            name="deliveryId"
            value={delivery?.delivery_id ?? ""}
          />

          <input type="hidden" name="expectedStatus" value={delivery?.status ?? ""} />
          <input type="hidden" name="newStatus" value={newStatus} />
          {!review && operation === "reopen" && (
            <label className="block space-y-2">
              <span>{t("Nuevo estado", "New status")}</span>
              <select className={field} value={newStatus} onChange={(e) => setNewStatus(e.target.value as DeliveryStatus)}>
                <option value="pending">{statusLabel("pending", es)}</option>
                <option value="scheduled">{statusLabel("scheduled", es)}</option>
                {delivery?.status === "delivered" && <option value="cancelled">{statusLabel("cancelled", es)}</option>}
              </select>
            </label>
          )}
          {!review && requiresDetails && (
            <>
              <label className="block space-y-2">
                <span className="text-sm font-medium">
                  {t("Título", "Title")}
                </span>

                <input
                  name="title"
                  required
                  maxLength={150}
                  value={title} onChange={(e) => setTitle(e.target.value)}
                  className={field}
                />
              </label>

              <label className="block space-y-2">
                <span className="text-sm font-medium">
                  {t(
                    "Descripción",
                    "Description",
                  )}
                </span>

                <textarea
                  name="description"
                  rows={4}
                  maxLength={2000}
                  value={description} onChange={(e) => setDescription(e.target.value)}
                  className={field}
                />
              </label>
            </>
          )}

          {!review && requiresSchedule && (
            <label className="block space-y-2">
              <span className="text-sm font-medium">
                {t(
                  operation === "create" ? "Fecha y hora (opcional)" : "Fecha y hora de entrega",
                  operation === "create" ? "Date and time (optional)" : "Delivery date and time",
                )}
              </span>

              <input
                type="datetime-local"
                required={operation !== "create"}
                value={localDate}
                onChange={(event) =>
                  setLocalDate(
                    event.target.value,
                  )
                }
                className={field}
              />

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  "Introduce la fecha según la zona horaria de tu dispositivo.",
                  "Enter the date using your device's time zone.",
                )}
              </p>
            </label>
          )}

          {(review || direct) && (
            <div className="space-y-3 rounded-xl bg-slate-100 p-4 text-sm dark:bg-white/5 break-words">
              <p>{t("¿Estás seguro de continuar con esta operación?", "Are you sure you want to continue?")}</p>
              <p className="font-semibold">{delivery?.title ?? title}</p>
              {operation === "reopen" && delivery && <>
                <p>{t("Estado anterior", "Previous status")}: {statusLabel(delivery.status, es)}</p>
                <p>{t("Nuevo estado", "New status")}: {statusLabel(newStatus, es)}</p>
                <p>{t("Fecha anterior", "Previous date")}: {formatDate(delivery.scheduled_at, lang)}</p>
                <p>{t("Nueva fecha", "New date")}: {formatDate(newStatus === "cancelled" ? delivery.scheduled_at : previewDate, lang)}</p>
                {delivery.status === "delivered" && <p>{t("Se retirará la fecha efectiva de entrega.", "The actual delivery date will be cleared.")}</p>}
              </>}
              {operation === "delete" && <p className="text-rose-600 dark:text-rose-400">{t("Esta entrega cancelada se eliminará definitivamente. Esta operación es irreversible.", "This cancelled delivery will be permanently deleted. This cannot be undone.")}</p>}
              {operation === "update" && <>
                <p>{t("Título anterior", "Previous title")}: {delivery?.title}</p>
                <p>{t("Nuevo título", "New title")}: {title}</p>
                <p className="whitespace-pre-wrap">{t("Descripción anterior", "Previous description")}: {delivery?.description || "—"}</p>
                <p className="whitespace-pre-wrap">{t("Nueva descripción", "New description")}: {description || "—"}</p>
              </>}
              {operation === "create" && <>
                <p className="whitespace-pre-wrap">{description || "—"}</p>
                <p>{t("Fecha prevista", "Scheduled date")}: {formatDate(previewDate, lang)}</p>
                <p>{t("Estado inicial", "Initial status")}: {statusLabel(previewDate ? "scheduled" : "pending", es)}</p>
              </>}
              {operation === "schedule" && <>
                <p>{t("Fecha anterior", "Previous date")}: {formatDate(delivery?.scheduled_at, lang)}</p>
                <p>{t("Nueva fecha", "New date")}: {formatDate(previewDate, lang)}</p>
              </>}
              {(operation === "deliver" || operation === "cancel") && <>
                <p>{t("Fecha prevista", "Scheduled date")}: {formatDate(delivery?.scheduled_at, lang)}</p>
                <p>{operation === "deliver" ? t("Confirma que el resultado fue entregado al cliente. Se registrará la hora real.", "Confirm the result was delivered to the client. The actual time will be recorded.") : t("La entrega quedará cancelada. Un administrador podrá corregir su estado o eliminarla.", "The delivery will remain cancelled. An administrator can correct its status or delete it.")}</p>
              </>}
            </div>
          )}

          {(state.error ||
            validationError) && (
            <p
              role="alert"
              className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-400"
            >
              {validationError || state.error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              disabled={pending}
              onClick={() => { if (review) { setReview(null); setValidationError(""); } else onClose(); }}
              className={secondary}
            >
              {t("Volver", "Back")}
            </button>

            <button
              type="submit"
              disabled={pending}
              className={
                destructive
                  ? "min-h-11 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  : primary
              }
            >
              {pending
                ? t(
                    "Procesando...",
                    "Processing...",
                  )
                : operation === "delete" ? t("Eliminar definitivamente", "Delete permanently") : operation === "cancel" ? t("Confirmar cancelación", "Confirm cancellation") : operation === "deliver" ? t("Confirmar entrega", "Confirm delivery") : review ? t("Confirmar", "Confirm") : t("Revisar", "Review")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function DeliveriesView({
  lang,
  projectId,
  canManage,
  deliveries,
  summary,
}: Props) {
  const es = lang === "es";

  const t = (spanish: string, english: string) =>
    es ? spanish : english;

  const [filter, setFilter] = useState<
    DeliveryStatus | "all" | "overdue"
  >("all");

  const [search, setSearch] =
    useState("");

  const [modal, setModal] =
    useState<ModalState | null>(null);

  const metrics = [
    {
      label: t(
        "Total de entregas",
        "Total deliveries",
      ),
      value: summary.total_deliveries,
      color: "text-blue-500",
    },
    {
      label: t(
        "Entregadas",
        "Delivered",
      ),
      value: summary.delivered_deliveries,
      color: "text-emerald-500",
    },
    {
      label: t(
        "Restantes",
        "Remaining",
      ),
      value: summary.remaining_deliveries,
      color: "text-amber-500",
    },
    {
      label: t(
        "Vencidas",
        "Overdue",
      ),
      value: summary.overdue_deliveries,
      color: "text-rose-500",
    },
  ];

  const filters: {
    id: DeliveryStatus | "all" | "overdue";
    label: string;
  }[] = [
    {
      id: "all",
      label: t("Todas", "All"),
    },
    {
      id: "pending",
      label: t("Pendientes", "Pending"),
    },
    {
      id: "scheduled",
      label: t("Programadas", "Scheduled"),
    },
    {
      id: "delivered",
      label: t("Entregadas", "Delivered"),
    },
    {
      id: "cancelled",
      label: t("Canceladas", "Cancelled"),
    },
    {
      id: "overdue",
      label: t("Vencidas", "Overdue"),
    },
  ];

  const visibleDeliveries = deliveries
    .filter((delivery) => {
      if (
        filter === "overdue" &&
        !delivery.is_overdue
      ) {
        return false;
      }

      if (
        filter !== "all" &&
        filter !== "overdue" &&
        delivery.status !== filter
      ) {
        return false;
      }

      const query = search
        .trim()
        .toLowerCase();

      return (
        !query ||
        `${delivery.title} ${delivery.description ?? ""}`
          .toLowerCase()
          .includes(query)
      );
    })
    .sort(
      (a, b) =>
        (a.scheduled_at ? new Date(a.scheduled_at).getTime() : Number.MAX_SAFE_INTEGER) -
        (b.scheduled_at ? new Date(b.scheduled_at).getTime() : Number.MAX_SAFE_INTEGER),
    );

  const progress =
    summary.completion_percentage;

  const progressWidth = Math.min(
    100,
    Math.max(0, progress ?? 0),
  );

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">
            {t(
              "Gestión de entregas",
              "Delivery management",
            )}
          </h2>

          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {t(
              "Consulta los compromisos, fechas y entregas del proyecto.",
              "Review project commitments, deadlines and deliveries.",
            )}
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            className={primary}
            onClick={() =>
              setModal({
                operation: "create",
              })
            }
          >
            + {t(
              "Nueva entrega",
              "New delivery",
            )}
          </button>
        )}
      </header>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {metrics.map((metric) => (
          <section
            key={metric.label}
            className={panel}
          >
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {metric.label}
            </p>

            <p
              className={`mt-3 text-3xl font-bold tabular-nums ${metric.color}`}
            >
              {metric.value}
            </p>
          </section>
        ))}
      </div>

      <section className={panel}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">
            {t(
              "Progreso de entregas",
              "Delivery progress",
            )}
          </h3>

          <span className="font-bold tabular-nums">
            {progress == null
              ? "—"
              : `${progress.toFixed(2)}%`}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label={t(
            "Progreso",
            "Progress",
          )}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressWidth}
          className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
        >
          <div
            className="h-full rounded-full bg-blue-600 transition-all"
            style={{
              width: `${progressWidth}%`,
            }}
          />
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div>
            <p className="text-slate-500">
              {t("A tiempo", "On time")}
            </p>

            <strong className="text-emerald-500">
              {summary.on_time_deliveries}
            </strong>
          </div>

          <div>
            <p className="text-slate-500">
              {t("Con retraso", "Late")}
            </p>

            <strong className="text-amber-500">
              {summary.late_deliveries}
            </strong>
          </div>

          <div>
            <p className="text-slate-500">
              {t("Canceladas", "Cancelled")}
            </p>

            <strong>
              {summary.cancelled_deliveries}
            </strong>
          </div>
        </div>
      </section>

      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">
            {t(
              "Entregas del proyecto",
              "Project deliveries",
            )}
          </h3>

          <input
            type="search"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            aria-label={t(
              "Buscar entregas",
              "Search deliveries",
            )}
            placeholder={t(
              "Buscar entregas...",
              "Search deliveries...",
            )}
            className={`${field} sm:max-w-xs`}
          />
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={
                filter === item.id
              }
              onClick={() =>
                setFilter(item.id)
              }
              className={`shrink-0 rounded-xl px-3 py-2 text-sm font-medium ${
                filter === item.id
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          {t(
            "Fechas mostradas en la zona horaria de Calgary.",
            "Dates displayed in Calgary's time zone.",
          )}
        </p>

        {visibleDeliveries.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-200 p-10 text-center dark:border-white/10">
            <p className="text-sm text-slate-500">
              {t(
                "No hay entregas para mostrar.",
                "No deliveries to display.",
              )}
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {visibleDeliveries.map(
              (delivery) => {
                const open =
                  delivery.status ===
                    "pending" ||
                  delivery.status ===
                    "scheduled";

                return (
                  <article
                    key={delivery.delivery_id}
                    className="rounded-2xl border border-slate-200 p-4 dark:border-white/10"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="break-words font-semibold">
                          {delivery.title}
                        </h4>

                        {delivery.description && (
                          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-500 dark:text-slate-400">
                            {
                              delivery.description
                            }
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            statusStyles[
                              delivery.status
                            ]
                          }`}
                        >
                          {statusLabel(
                            delivery.status,
                            es,
                          )}
                        </span>

                        {delivery.is_overdue && (
                          <span className="rounded-full bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-500">
                            {t(
                              "Vencida",
                              "Overdue",
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-xs text-slate-500">
                          {t(
                            "Fecha prevista",
                            "Scheduled date",
                          )}
                        </p>

                        <p className="mt-1 font-medium">
                          {formatDate(
                            delivery.scheduled_at,
                            lang,
                          )}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          {t(
                            "Fecha de entrega",
                            "Delivered at",
                          )}
                        </p>

                        <p className="mt-1 font-medium">
                          {formatDate(
                            delivery.delivered_at,
                            lang,
                          )}
                        </p>
                      </div>
                    </div>

                    {delivery.status ===
                      "delivered" && (
                      <p
                        className={`mt-4 text-xs font-semibold ${
                          delivery.delivered_on_time
                            ? "text-emerald-500"
                            : "text-amber-500"
                        }`}
                      >
                        {delivery.delivered_on_time
                          ? t(
                              "Entregada a tiempo",
                              "Delivered on time",
                            )
                          : t(
                              "Entregada con retraso",
                              "Delivered late",
                            )}
                      </p>
                    )}

                    {canManage && open && (
                      <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-white/10">
                        <button
                          type="button"
                          className={secondary}
                          onClick={() =>
                            setModal({
                              operation: "update",
                              delivery,
                            })
                          }
                        >
                          {t("Editar", "Edit")}
                        </button>

                        <button
                          type="button"
                          className={secondary}
                          onClick={() =>
                            setModal({
                              operation: "schedule",
                              delivery,
                            })
                          }
                        >
                          {delivery.status ===
                          "scheduled"
                            ? t(
                                "Reprogramar",
                                "Reschedule",
                              )
                            : t(
                                "Programar",
                                "Schedule",
                              )}
                        </button>

                        {delivery.status ===
                          "scheduled" && (
                          <button
                            type="button"
                            className="min-h-10 rounded-xl bg-emerald-500/10 px-3 text-sm font-semibold text-emerald-600 dark:text-emerald-400"
                            onClick={() =>
                              setModal({
                                operation: "deliver",
                                delivery,
                              })
                            }
                          >
                            {t(
                              "Marcar entregada",
                              "Mark delivered",
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          className="min-h-10 rounded-xl bg-rose-500/10 px-3 text-sm font-semibold text-rose-600 dark:text-rose-400"
                          onClick={() =>
                            setModal({
                              operation: "cancel",
                              delivery,
                            })
                          }
                        >
                          {t(
                            "Cancelar",
                            "Cancel",
                          )}
                        </button>
                      </div>
                    )}
                    {canManage && !open && (
                      <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-white/10">
                        <button type="button" className={secondary} onClick={() => setModal({operation: "reopen", delivery})}>{t("Editar estado", "Edit status")}</button>
                        {delivery.status === "cancelled" && <button type="button" className="min-h-10 rounded-xl bg-rose-500/10 px-3 text-sm font-semibold text-rose-600 dark:text-rose-400" onClick={() => setModal({operation: "delete", delivery})}>{t("Eliminar", "Delete")}</button>}
                      </div>
                    )}
                  </article>
                );
              },
            )}
          </div>
        )}
      </section>

      {modal && canManage && (
        <DeliveryModal
          key={`${modal.operation}-${modal.delivery?.delivery_id ?? "new"}`}
          lang={lang}
          projectId={projectId}
          modal={modal}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}