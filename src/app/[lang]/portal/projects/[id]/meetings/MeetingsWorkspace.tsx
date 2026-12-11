"use client";

import {
  useMemo,
  useRef,
  useEffect,
  useState,
  useTransition,
} from "react";

import { useRouter } from "next/navigation";

import {
  CalendarDays,
  Clock3,
  Video,
  MapPin,
  Plus,
  CheckCircle2,
  CalendarClock,
  X,
  FileText,
  LockKeyhole,
} from "lucide-react";

import type {
  ProjectMeetingsData,
  MeetingWithDetails,
  MeetingChangeRequest,
} from "@/backend/meetings/queries";

import {
  proposeMeeting,
  editPendingMeeting,
  respondMeeting,
  cancelPendingMeeting,
  rescheduleMeeting,
  cancelMeeting,
  respondMeetingProposal,
  withdrawMeetingChange,
  updateMeetingOutcome,
  updateMeetingNotes,
} from "./actions";

type Props = {
  projectId: string;
  lang: "es" | "en";
  data: ProjectMeetingsData;
};

type Mode =
  | "create"
  | "edit"
  | "reschedule"
  | "cancel"
  | "notes"
  | null;

type Filter =
  | "all"
  | "pending"
  | "confirmed"
  | "closed";

type Result =
  | { ok: true; value: string }
  | { ok: false; error: string };

const fieldClass =
  "w-full rounded-xl border border-black/10 bg-transparent px-3 py-2.5 text-sm outline-none focus:border-blue-500 dark:border-white/15";

const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 px-4 py-2 text-sm font-medium transition hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/10";

const primaryClass =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50";

const dangerClass =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/20 px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400";

const panelClass =
  "rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#151E2B]";

const statusStyles: Record<string, string> = {
  pending:
    "bg-amber-500/10 text-amber-700 dark:text-amber-300",

  confirmed:
    "bg-blue-500/10 text-blue-700 dark:text-blue-300",

  completed:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",

  analyzed:
    "bg-violet-500/10 text-violet-700 dark:text-violet-300",

  cancelled:
    "bg-slate-500/10 text-slate-600 dark:text-slate-300",

  rejected:
    "bg-red-500/10 text-red-700 dark:text-red-300",

  no_show:
    "bg-orange-500/10 text-orange-700 dark:text-orange-300",

  approved:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
};

function toLocalInput(value: string) {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "";
  }

  const local = new Date(
    date.getTime() -
      date.getTimezoneOffset() * 60_000,
  );

  return local.toISOString().slice(0, 16);
}

function jsonObject(value: unknown) {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value)
  ) {
    return value as Record<string, unknown>;
  }

  return {};
}

function getChangeDetails(
  change: MeetingChangeRequest,
) {
  const fields = jsonObject(
    change.proposed_changes,
  );

  return {
    scheduledAt:
      typeof fields.scheduled_at === "string"
        ? fields.scheduled_at
        : null,

    durationMinutes:
      typeof fields.duration_minutes === "number"
        ? fields.duration_minutes
        : null,

    meetingUrl:
      typeof fields.meeting_url === "string"
        ? fields.meeting_url
        : null,

    mode: fields.meeting_mode,
    location: fields.meeting_location,
    action: fields.action,
  };
}

export default function MeetingsWorkspace({
  projectId,
  lang,
  data,
}: Props) {
  const router = useRouter();

  const [busy, startTransition] = useTransition();
  const lock = useRef(false);
  const [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const [confirmation, setConfirmation] = useState<{ action: () => Promise<Result>; message?: string; summary: string } | null>(null);

  const [mode, setMode] = useState<Mode>(null);

  const [selected, setSelected] =
    useState<MeetingWithDetails | null>(null);

  const [filter, setFilter] =
    useState<Filter>("all");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] =
    useState("");

  const [scheduledAt, setScheduledAt] =
    useState("");

  const [duration, setDuration] = useState(60);

  const [meetingUrl, setMeetingUrl] =
    useState("");

  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const [meetingType, setMeetingType] =
    useState<"online" | "in_person">("online");

  const [location, setLocation] = useState("");

  const [timezone, setTimezone] = useState("");

  const es = lang === "es";

  const t = (spanish: string, english: string) =>
    es ? spanish : english;

  const isAdmin = data.accessSide === "studio";

  const currentRole = isAdmin ? "admin" : "client";

  function formatDate(value: string | null) {
    if (!value) {
      return t("Sin fecha", "No date");
    }

    const date = new Date(value);

    if (!Number.isFinite(date.getTime())) {
      return t("Fecha inválida", "Invalid date");
    }

    return new Intl.DateTimeFormat(
      es ? "es-CO" : "en-CA",
      {
        dateStyle: "medium",
        timeStyle: "short",
        
      },
    ).format(date);
  }

  function statusLabel(status: string) {
    const labels: Record<string, string> = {
      pending: t("Pendiente", "Pending"),
      confirmed: t("Confirmada", "Confirmed"),
      rejected: t("Rechazada", "Rejected"),
      cancelled: t("Cancelada", "Cancelled"),
      completed: t("Completada", "Completed"),
      no_show: t("No realizada", "No show"),
      analyzed: t("Finalizada (histórica)", "Closed (legacy)"),
      approved: t("Aprobada", "Approved"),
    };

    return labels[status] ?? status;
  }

  function clearMessages() {
    setError("");
    setSuccess("");
  }

  function openForm(
    nextMode: Mode,
    meeting?: MeetingWithDetails,
  ) {
    if (busy) return;

    clearMessages();

    setMode(nextMode);
    setSelected(meeting ?? null);

    setTitle(meeting?.title ?? "");
    setDescription(meeting?.description ?? "");

    setScheduledAt(
      meeting
        ? toLocalInput(meeting.scheduled_at)
        : "",
    );

    setDuration(meeting?.duration_minutes ?? 60);
    setMeetingUrl(meeting?.meeting_url ?? "");

    setMeetingType(
      meeting?.meeting_mode === "in_person" ? "in_person" : "online",
    );

    setLocation(meeting?.meeting_location ?? "");
    setReason("");
    setNotes(meeting?.notes ?? "");

    setTimezone(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
  }

  function closeForm() {
    if (busy) return;

    setMode(null);
    setSelected(null);
    setError("");
  }

  function execute(
    action: () => Promise<Result>,
    message?: string,
    summary?: string,
  ) {
    if (busy || lock.current) return;
    setConfirmation({ action, message, summary: summary ?? message ?? t("¿Confirmas esta operación?", "Confirm this operation?") });
  }
  function confirmOperation() {
    if (!confirmation || lock.current) return;
    const {action, message} = confirmation;
    lock.current = true;
    setConfirmation(null);

    clearMessages();

    startTransition(async () => {
      try {
        const result = await action();

        if (!result.ok) {
          const errors: Record<string,string> = {"Meeting has not started yet": "La reunión aún no ha comenzado.", "Meeting has not ended yet": "La reunión aún no ha terminado.", "Resolve pending meeting changes before recording the outcome": "Resuelve las solicitudes pendientes antes de registrar el resultado.", "Reschedule request contains no changes": "La solicitud no contiene cambios.", "Invalid meeting modality or location": "Modalidad o lugar inválido."};
          setError(es ? errors[result.error] ?? t("No se pudo realizar la operación. Revisa el estado y los permisos.", result.error) : result.error);
          return;
        }

        setMode(null);
        setSelected(null);

        setSuccess(
          message ??
            t(
              "Operación realizada correctamente.",
              "Operation completed successfully.",
            ),
        );

        router.refresh();
      } catch {
        setError(
          t(
            "Ocurrió un error inesperado.",
            "An unexpected error occurred.",
          ),
        );
      } finally { lock.current = false; }
    });
  }

  const filteredMeetings = useMemo(() => {
    return data.meetings.filter((meeting) => {
      if (filter === "all") return true;

      if (filter === "pending") {
        return meeting.status === "pending";
      }

      if (filter === "confirmed") {
        return meeting.status === "confirmed";
      }

      return [
        "cancelled",
        "rejected",
        "completed",
        "no_show",
        "analyzed",
      ].includes(meeting.status);
    });
  }, [data.meetings, filter]);

  const awaitingInitial = data.meetings.filter(
    (meeting) =>
      meeting.status === "pending" &&
      meeting.creator_role !== currentRole,
  );

  const awaitingChanges = data.meetings.flatMap(
    (meeting) =>
      meeting.changes
        .filter(
          (change) =>
            change.status === "pending" &&
            change.requester_role !== currentRole,
        )
        .map((change) => ({
          meeting,
          change,
        })),
  );

  const confirmedCount = data.meetings.filter(
    (meeting) => meeting.status === "confirmed",
  ).length;

  const awaitingCount =
    awaitingInitial.length + awaitingChanges.length;

  function submitForm() {
    if (!mode || busy) return;

    clearMessages();

    if (mode === "notes" && selected) {
      execute(() =>
        updateMeetingNotes(
          projectId,
          selected.meeting_id,
          notes,
        ),
      );

      return;
    }

    if (mode === "cancel" && selected) {
      execute(() =>
        selected.status === "pending"
          ? cancelPendingMeeting(
              projectId,
              selected.meeting_id,
            )
          : cancelMeeting(
              projectId,
              selected.meeting_id,
              reason,
            ),
      );

      return;
    }

    const date = new Date(scheduledAt);

    if (
      !Number.isFinite(date.getTime()) ||
      date.getTime() <= Date.now()
    ) {
      setError(
        t(
          "Selecciona una fecha futura válida.",
          "Select a valid future date.",
        ),
      );

      return;
    }

    if (
      !Number.isInteger(duration) ||
      duration < 15 ||
      duration > 480
    ) {
      setError(
        t(
          "La duración debe estar entre 15 y 480 minutos.",
          "Duration must be between 15 and 480 minutes.",
        ),
      );

      return;
    }

    const schedule = {
      scheduledAt: date.toISOString(),
      durationMinutes: duration,
      meetingUrl:
        meetingType === "online"
          ? meetingUrl.trim()
          : "",
      meetingMode: meetingType,
      meetingLocation: meetingType === "in_person" ? location.trim() : "",
    };

    if (meetingType === "in_person" ? !location.trim() : !/^https:\/\/[^\s]+$/i.test(meetingUrl.trim())) { setError(t("Ingresa un lugar o enlace HTTPS válido según la modalidad.", "Enter a valid location or HTTPS link for the meeting type.")); return; }
    const summary = `${title || selected?.title || ""}\n${formatDate(schedule.scheduledAt)} · ${duration} min\n${meetingType === "in_person" ? t("Presencial", "In person") + ": " + location : t("En línea", "Online") + ": " + meetingUrl}`;
    if (mode === "reschedule" && selected) {
      execute(() =>
        rescheduleMeeting(
          projectId,
          selected.meeting_id,
          schedule,
          reason,
        ), undefined, summary,
      );

      return;
    }

    if (!title.trim()) {
      setError(
        t(
          "Escribe el título de la reunión.",
          "Enter a meeting title.",
        ),
      );

      return;
    }

    const cleanDescription = description.trim();

    const finalDescription = cleanDescription;

    const input = {
      ...schedule,
      title: title.trim(),
      description: finalDescription,
    };

    if (mode === "create") {
      execute(() =>
        proposeMeeting(projectId, input), undefined, summary,
      );

      return;
    }

    if (mode === "edit" && selected) {
      execute(() =>
        editPendingMeeting(
          projectId,
          selected.meeting_id,
          input,
        ), undefined, summary,
      );
    }
  }

  function respondInitial(
    meeting: MeetingWithDetails,
    approve: boolean,
  ) {
    execute(
      () =>
        respondMeeting(
          projectId,
          meeting.meeting_id,
          approve,
          meeting.updated_at,
        ),

      approve
        ? t(
            "Reunión aprobada.",
            "Meeting approved.",
          )
        : t(
            "Reunión rechazada.",
            "Meeting rejected.",
          ),
      `${approve ? t("¿Aprobar solicitud?", "Approve request?") : t("¿Rechazar solicitud?", "Reject request?")}\n${meeting.title}`,
    );
  }

  function respondChange(
    meeting: MeetingWithDetails,
    change: MeetingChangeRequest,
    approve: boolean,
  ) {
    execute(
      () =>
        respondMeetingProposal(
          projectId,
          meeting.meeting_id,
          change.request_id,
          approve,
        ),

      approve
        ? t(
            "Solicitud aprobada.",
            "Request approved.",
          )
        : t(
            "Solicitud rechazada.",
            "Request rejected.",
          ),
      `${approve ? t("¿Aprobar solicitud?", "Approve request?") : t("¿Rechazar solicitud?", "Reject request?")}\n${meeting.title}`,
    );
  }

  function renderStatus(status: string) {
    return (
      <span
        className={`rounded-full px-3 py-1 text-xs font-medium ${
          statusStyles[status] ??
          "bg-slate-500/10 text-slate-500"
        }`}
      >
        {statusLabel(status)}
      </span>
    );
  }

  function renderChange(
    change: MeetingChangeRequest, meeting: MeetingWithDetails,
  ) {
    const details = getChangeDetails(change);

    return (
      <div className="space-y-2 text-sm">
        <p className="font-medium">
          {t(
            "Solicitud de cambio",
            "Change request",
          )}
        </p>

        {details.scheduledAt && (
          <p>
            {t("Nueva fecha:", "New date:")}{" "}
            {formatDate(details.scheduledAt)}
          </p>
        )}

        {details.durationMinutes !== null && (
          <p>
            {t("Duración:", "Duration:")}{" "}
            {details.durationMinutes} min
          </p>
        )}

        {details.meetingUrl &&
          /^https:\/\//i.test(
            details.meetingUrl,
          ) && (
            <a
              href={details.meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="break-all text-blue-600 underline dark:text-blue-400"
            >
              {t(
                "Enlace propuesto",
                "Proposed meeting link",
              )}
            </a>
          )}

        {change.reason && (
          <p className="whitespace-pre-wrap text-neutral-600 dark:text-neutral-300">
            {change.reason}
          </p>
        )}

        {details.action === "cancel" ? <p>{t("Solicitud de cancelación", "Cancellation request")}</p> : <div className="grid gap-2 sm:grid-cols-2">
          {change.status === "pending" && <div className="rounded-lg border p-3"><strong>{t("Reunión actual", "Current meeting")}</strong><p>{formatDate(meeting.scheduled_at)}</p><p>{meeting.duration_minutes} min</p><p>{meeting.meeting_mode === "in_person" ? meeting.meeting_location : meeting.meeting_url}</p></div>}
          <div className="rounded-lg border p-3"><strong>{t("Propuesta", "Proposal")}</strong><p>{formatDate(details.scheduledAt)}</p><p>{details.durationMinutes} min</p><p>{details.mode === "in_person" ? t("Presencial", "In person") : details.mode === "online" || details.meetingUrl ? t("En línea", "Online") : t("Modalidad no especificada", "Mode not specified")}</p><p>{typeof details.location === "string" ? details.location : details.meetingUrl}</p></div>
        </div>}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-7 px-4 py-6 text-neutral-900 dark:text-neutral-100 sm:px-6">

      {/* HEADER */}

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            D/S Studio
          </p>

          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            {t("Reuniones", "Meetings")}
          </h1>

          <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
            {t(
              "Coordina reuniones y administra las solicitudes del proyecto.",
              "Schedule meetings and manage project requests.",
            )}
          </p>

          <p className="mt-2 text-xs text-neutral-500">
            {t(
              "Horarios mostrados en la zona horaria de tu dispositivo.",
              "Times displayed in your device time zone.",
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          className={primaryClass}
          onClick={() => openForm("create")}
        >
          <Plus size={17} />

          {t("Nueva reunión", "New meeting")}
        </button>
      </header>

      {/* FEEDBACK */}

      {error && !mode && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        >
          {success}
        </div>
      )}

      {/* STATISTICS */}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            label: t(
              "Total de reuniones",
              "Total meetings",
            ),
            value: data.meetings.length,
            icon: CalendarDays,
            color: "text-blue-500",
          },
          {
            label: t(
              "Confirmadas",
              "Confirmed",
            ),
            value: confirmedCount,
            icon: CheckCircle2,
            color: "text-emerald-500",
          },
          {
            label: t(
              "Requieren respuesta",
              "Awaiting response",
            ),
            value: awaitingCount,
            icon: CalendarClock,
            color: "text-amber-500",
          },
        ].map((metric) => {
          const Icon = metric.icon;

          return (
            <div
              key={metric.label}
              className={panelClass}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                  {metric.label}
                </p>

                <Icon
                  size={19}
                  className={metric.color}
                />
              </div>

              <p className="mt-3 text-3xl font-semibold">
                {metric.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* REQUESTS AWAITING RESPONSE */}

      {awaitingCount > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">
            {t(
              "Solicitudes por responder",
              "Requests awaiting response",
            )}
          </h2>

          {awaitingInitial.map((meeting) => (
            <article
              key={meeting.meeting_id}
              className="rounded-2xl border border-amber-300/50 bg-amber-50/40 p-5 dark:border-amber-700/40 dark:bg-amber-950/10"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                    {t(
                      "Nueva reunión",
                      "New meeting",
                    )}
                  </p>

                  <h3 className="font-semibold">
                    {meeting.title}
                  </h3>

                  <p className="text-sm">
                    {formatDate(
                      meeting.scheduled_at,
                    )}
                  </p>

                  <p className="text-xs text-neutral-500">
                    {meeting.duration_minutes} min
                    {" · "}
                    {meeting.creator_name}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className={buttonClass}
                    onClick={() =>
                      respondInitial(
                        meeting,
                        false,
                      )
                    }
                  >
                    {t("Rechazar", "Reject")}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    className={primaryClass}
                    onClick={() =>
                      respondInitial(
                        meeting,
                        true,
                      )
                    }
                  >
                    {t("Aprobar", "Approve")}
                  </button>
                </div>
              </div>
            </article>
          ))}

          {awaitingChanges.map(
            ({ meeting, change }) => (
              <article
                key={change.request_id}
                className="rounded-2xl border border-amber-300/50 bg-amber-50/40 p-5 dark:border-amber-700/40 dark:bg-amber-950/10"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-3">
                    <h3 className="font-semibold">
                      {meeting.title}
                    </h3>

                    {renderChange(change, meeting)}

                    <p className="text-xs text-neutral-500">
                      {change.requester_name}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      className={buttonClass}
                      onClick={() =>
                        respondChange(
                          meeting,
                          change,
                          false,
                        )
                      }
                    >
                      {t("Rechazar", "Reject")}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      className={primaryClass}
                      onClick={() =>
                        respondChange(
                          meeting,
                          change,
                          true,
                        )
                      }
                    >
                      {t("Aprobar", "Approve")}
                    </button>
                  </div>
                </div>
              </article>
            ),
          )}
        </section>
      )}

      {/* MEETING LIST */}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {t(
              "Todas las reuniones",
              "All meetings",
            )}
          </h2>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", t("Todas", "All")],
                [
                  "pending",
                  t("Pendientes", "Pending"),
                ],
                [
                  "confirmed",
                  t(
                    "Confirmadas",
                    "Confirmed",
                  ),
                ],
                [
                  "closed",
                  t("Finalizadas", "Closed"),
                ],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() =>
                  setFilter(value)
                }
                className={
                  filter === value
                    ? primaryClass
                    : buttonClass
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredMeetings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-black/15 p-12 text-center dark:border-white/15">
            <CalendarDays
              size={32}
              className="mx-auto mb-4 text-neutral-400"
            />

            <p className="font-medium">
              {t(
                "No hay reuniones para mostrar.",
                "No meetings to display.",
              )}
            </p>

            <p className="mt-2 text-sm text-neutral-500">
              {t(
                "Puedes proponer una nueva reunión.",
                "You can propose a new meeting.",
              )}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredMeetings.map(
              (meeting) => {
                const pendingChanges =
                  meeting.changes.filter(
                    (change) =>
                      change.status ===
                      "pending",
                  );

                const hasPendingChange =
                  Boolean(
                    meeting.pending_change_id,
                  ) ||
                  pendingChanges.length > 0;

                const ownsMeeting =
                  meeting.created_by ===
                  data.userId;

                return (
                  <article
                    key={meeting.meeting_id}
                    className={`${panelClass} min-w-0 space-y-4`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="break-words text-lg font-semibold">
                          {meeting.title}
                        </h3>

                        <p className="mt-1 text-xs text-neutral-500">
                          {t(
                            "Propuesta por",
                            "Proposed by",
                          )}{" "}
                          {meeting.creator_name}
                        </p>
                      </div>

                      {renderStatus(
                        meeting.status,
                      )}
                    </div>

                    {meeting.description && (
                      <p className="whitespace-pre-wrap break-words text-sm text-neutral-600 dark:text-neutral-300">
                        {meeting.description}
                      </p>
                    )}

                    <div className="space-y-3 text-sm">
                      <div className="flex items-center gap-2">
                        <CalendarDays
                          size={16}
                          className="shrink-0 text-blue-500"
                        />

                        {formatDate(
                          meeting.scheduled_at,
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <Clock3
                          size={16}
                          className="shrink-0 text-violet-500"
                        />

                        {meeting.duration_minutes}{" "}
                        {t(
                          "minutos",
                          "minutes",
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {meeting.meeting_mode === "online" ? (
                          <>
                            <Video
                              size={16}
                              className="text-emerald-500"
                            />

                            {t(
                              "Reunión en línea",
                              "Online meeting",
                            )}
                          </>
                        ) : (
                          <>
                            <MapPin
                              size={16}
                              className="text-neutral-500"
                            />

                            {t(
                              meeting.meeting_mode === "in_person" ? "Presencial" : "Modalidad sin definir",
                              meeting.meeting_mode === "in_person" ? "In person" : "Mode not specified",
                            )} {meeting.meeting_location ?? (meeting.meeting_mode ? "" : t("Modalidad sin definir", "Mode not specified"))}
                          </>
                        )}
                      </div>
                    </div>

                    {meeting.status ===
                      "pending" && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        {t(
                          "Horario propuesto, pendiente de aprobación.",
                          "Proposed time, awaiting approval.",
                        )}
                      </p>
                    )}

                    {meeting.meeting_url &&
                      /^https:\/\//i.test(
                        meeting.meeting_url,
                      ) && (
                        <a
                          href={
                            meeting.meeting_url
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 underline dark:text-blue-400"
                        >
                          <Video size={15} />

                          {t(
                            "Abrir enlace de reunión",
                            "Open meeting link",
                          )}
                        </a>
                      )}

                    {/* PENDING CHANGES */}

                    {pendingChanges.map(
                      (change) => (
                        <div
                          key={
                            change.request_id
                          }
                          className="space-y-3 rounded-xl bg-amber-500/5 p-3"
                        >
                          {renderChange(change, meeting)}

                          <p className="text-xs text-amber-600 dark:text-amber-400">
                            {change.requester_role ===
                            currentRole
                              ? t(
                                  "Esperando a la otra parte.",
                                  "Waiting for the other side.",
                                )
                              : t(
                                  "Requiere tu respuesta.",
                                  "Requires your response.",
                                )}
                          </p>

                          {change.requested_by ===
                            data.userId && (
                            <button
                              type="button"
                              disabled={busy}
                              className={
                                buttonClass
                              }
                              onClick={() =>
                                execute(() =>
                                  withdrawMeetingChange(
                                    projectId,
                                    meeting.meeting_id,
                                    change.request_id,
                                  ),
                                )
                              }
                            >
                              {t(
                                "Retirar solicitud",
                                "Withdraw request",
                              )}
                            </button>
                          )}
                        </div>
                      ),
                    )}

                    {/* MEETING ACTIONS */}

                    <div className="flex flex-wrap gap-2 border-t border-black/10 pt-4 dark:border-white/10">

                      {meeting.status ===
                        "pending" &&
                        ownsMeeting && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              className={
                                buttonClass
                              }
                              onClick={() =>
                                openForm(
                                  "edit",
                                  meeting,
                                )
                              }
                            >
                              {t(
                                "Editar",
                                "Edit",
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              className={
                                dangerClass
                              }
                              onClick={() =>
                                openForm(
                                  "cancel",
                                  meeting,
                                )
                              }
                            >
                              {t(
                                "Cancelar",
                                "Cancel",
                              )}
                            </button>
                          </>
                        )}

                      {meeting.status ===
                        "confirmed" &&
                        !hasPendingChange && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              className={
                                buttonClass
                              }
                              onClick={() =>
                                openForm(
                                  "reschedule",
                                  meeting,
                                )
                              }
                            >
                              {t(
                                "Reprogramar",
                                "Reschedule",
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              className={
                                dangerClass
                              }
                              onClick={() =>
                                openForm(
                                  "cancel",
                                  meeting,
                                )
                              }
                            >
                              {t(
                                "Solicitar cancelación",
                                "Request cancellation",
                              )}
                            </button>
                          </>
                        )}

                      {isAdmin && (
                        <button
                          type="button"
                          disabled={busy}
                          className={
                            buttonClass
                          }
                          onClick={() =>
                            openForm(
                              "notes",
                              meeting,
                            )
                          }
                        >
                          <LockKeyhole
                            size={14}
                          />

                          {t(
                            "Notas privadas",
                            "Private notes",
                          )}
                        </button>
                      )}

                      {isAdmin &&
                        meeting.status ===
                          "confirmed" &&
                        !hasPendingChange && (
                          <>
                            <button
                              type="button"
                              disabled={busy || now < Date.parse(meeting.scheduled_at)}
                              className={
                                buttonClass
                              }
                              onClick={() =>
                                execute(() =>
                                  updateMeetingOutcome(
                                    projectId,
                                    meeting.meeting_id,
                                    "completed",
                                  ), undefined, t("¿Completar reunión?", "Complete meeting?") + ": " + meeting.title,
                                )
                              }
                            >
                              {t(
                                "Completar",
                                "Complete",
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={busy || now < Date.parse(meeting.scheduled_at) + meeting.duration_minutes * 60000}
                              className={
                                buttonClass
                              }
                              onClick={() =>
                                execute(() =>
                                  updateMeetingOutcome(
                                    projectId,
                                    meeting.meeting_id,
                                    "no_show",
                                  ), undefined, t("¿Marcar como no realizada?", "Mark as no show?") + ": " + meeting.title,
                                )
                              }
                            >
                              {t(
                                "No realizada",
                                "No show",
                              )}
                            </button>
                          </>
                        )}

                    </div>

                    {/* PRIVATE NOTES */}

                    {isAdmin &&
                      meeting.notes && (
                        <div className="space-y-2 rounded-xl border border-violet-500/15 bg-violet-500/5 p-3">
                          <p className="flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-300">
                            <LockKeyhole
                              size={14}
                            />

                            {t(
                              "Notas internas",
                              "Internal notes",
                            )}
                          </p>

                          <p className="whitespace-pre-wrap break-words text-sm">
                            {meeting.notes}
                          </p>
                        </div>
                      )}

                    {/* CHANGE HISTORY */}

                    {meeting.changes.length >
                      0 && (
                      <details className="rounded-xl border border-black/10 p-3 dark:border-white/10">
                        <summary className="cursor-pointer text-sm font-medium">
                          {t(
                            "Historial de solicitudes",
                            "Request history",
                          )}{" "}
                          (
                          {
                            meeting.changes
                              .length
                          }
                          )
                        </summary>

                        <div className="mt-4 space-y-3">
                          {meeting.changes.map(
                            (change) => (
                              <div
                                key={
                                  change.request_id
                                }
                                className="space-y-2 border-b border-black/10 pb-3 last:border-0 dark:border-white/10"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-xs text-neutral-500">
                                    {
                                      change.requester_name
                                    }
                                  </p>

                                  {renderStatus(
                                    change.status,
                                  )}
                                </div>

                                {renderChange(
                                  change, meeting,
                                )}

                                <p className="text-xs text-neutral-500">
                                  {formatDate(
                                    change.created_at,
                                  )}
                                </p>
                              </div>
                            ),
                          )}
                        </div>
                      </details>
                    )}
                  </article>
                );
              },
            )}
          </div>
        )}
      </section>

      {confirmation && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"><div role="dialog" aria-modal="true" aria-label={t("Confirmar operación", "Confirm operation")} className="w-full max-w-md rounded-2xl bg-white p-6 dark:bg-neutral-900 space-y-4"><h2 className="text-lg font-semibold">{t("Confirmar operación", "Confirm operation")}</h2><p className="whitespace-pre-wrap break-words">{confirmation.summary}</p><div className="flex justify-end gap-2"><button className={buttonClass} onClick={() => setConfirmation(null)}>{t("Volver", "Back")}</button><button className={primaryClass} onClick={confirmOperation}>{t("Confirmar", "Confirm")}</button></div></div></div>}
      {/* MEETING MODAL */}

      {mode && !confirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="meeting-form-title"
            className="max-h-[90vh] w-full max-w-xl space-y-5 overflow-y-auto rounded-2xl bg-white p-6 text-neutral-900 shadow-2xl dark:bg-neutral-900 dark:text-neutral-100"
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="meeting-form-title"
                className="text-xl font-semibold"
              >
                {mode === "create"
                  ? t(
                      "Proponer reunión",
                      "Propose meeting",
                    )
                  : mode === "edit"
                    ? t(
                        "Editar reunión",
                        "Edit meeting",
                      )
                    : mode === "reschedule"
                      ? t(
                          "Reprogramar reunión",
                          "Reschedule meeting",
                        )
                      : mode === "notes"
                        ? t(
                            "Notas privadas",
                            "Private notes",
                          )
                        : t(
                            "Cancelar reunión",
                            "Cancel meeting",
                          )}
              </h2>

              <button
                type="button"
                disabled={busy}
                onClick={closeForm}
                aria-label={t(
                  "Cerrar",
                  "Close",
                )}
                className={buttonClass}
              >
                <X size={17} />
              </button>
            </div>

            {(mode === "create" ||
              mode === "edit") && (
              <>
                <label className="block space-y-2 text-sm">
                  <span>
                    {t("Título", "Title")}
                  </span>

                  <input
                    className={fieldClass}
                    value={title}
                    maxLength={150}
                    onChange={(event) =>
                      setTitle(
                        event.target.value,
                      )
                    }
                  />
                </label>

                <label className="block space-y-2 text-sm">
                  <span>
                    {t(
                      "Descripción",
                      "Description",
                    )}
                  </span>

                  <textarea
                    className={fieldClass}
                    value={description}
                    maxLength={2000}
                    rows={4}
                    onChange={(event) =>
                      setDescription(
                        event.target.value,
                      )
                    }
                  />
                </label>

              </>
            )}
            {(mode === "create" || mode === "edit" || mode === "reschedule") && (<>
                <label className="block space-y-2 text-sm">
                  <span>
                    {t(
                      "Modalidad",
                      "Meeting type",
                    )}
                  </span>

                  <select
                    className={fieldClass}
                    value={meetingType}
                    onChange={(event) =>
                      setMeetingType(
                        event.target.value ===
                          "in_person"
                          ? "in_person"
                          : "online",
                      )
                    }
                  >
                    <option value="online">
                      {t(
                        "En línea",
                        "Online",
                      )}
                    </option>

                    <option value="in_person">
                      {t(
                        "Presencial",
                        "In person",
                      )}
                    </option>
                  </select>
                </label>

                {meetingType ===
                  "in_person" && (
                  <label className="block space-y-2 text-sm">
                    <span>
                      {t(
                        "Lugar",
                        "Location",
                      )}
                    </span>

                    <input
                      className={fieldClass}
                      value={location}
                      maxLength={500}
                      onChange={(event) =>
                        setLocation(
                          event.target.value,
                        )
                      }
                    />


                  </label>
                )}
              </>
            )}

            {(mode === "create" ||
              mode === "edit" ||
              mode === "reschedule") && (
              <>
                <label className="block space-y-2 text-sm">
                  <span>
                    {t(
                      "Fecha y hora",
                      "Date and time",
                    )}
                  </span>

                  <input
                    type="datetime-local"
                    className={fieldClass}
                    value={scheduledAt}
                    onChange={(event) =>
                      setScheduledAt(
                        event.target.value,
                      )
                    }
                  />

                  <p className="text-xs text-neutral-500">
                    {t(
                      "Zona horaria de tu dispositivo:",
                      "Your device time zone:",
                    )}{" "}
                    {timezone}
                  </p>
                </label>

                <label className="block space-y-2 text-sm">
                  <span>
                    {t(
                      "Duración en minutos",
                      "Duration in minutes",
                    )}
                  </span>

                  <input
                    type="number"
                    min={15}
                    max={480}
                    step={1}
                    className={fieldClass}
                    value={duration}
                    onChange={(event) =>
                      setDuration(
                        Number(
                          event.target.value,
                        ),
                      )
                    }
                  />
                </label>

                {(meetingType === "online") && (
                  <label className="block space-y-2 text-sm">
                    <span>
                      {t(
                        "Enlace de reunión",
                        "Meeting URL",
                      )}
                    </span>

                    <input
                      type="url"
                      className={fieldClass}
                      placeholder="https://"
                      maxLength={2000}
                      value={meetingUrl}
                      onChange={(event) =>
                        setMeetingUrl(
                          event.target.value,
                        )
                      }
                    />
                  </label>
                )}
              </>
            )}

            {mode === "cancel" && (
              <div className="rounded-xl bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-300">
                {selected?.status === "pending"
                  ? t(
                      "La reunión pendiente será cancelada.",
                      "The pending meeting will be cancelled.",
                    )
                  : t(
                      "La cancelación deberá ser aprobada por la otra parte.",
                      "Cancellation must be approved by the other side.",
                    )}
              </div>
            )}

            {(mode === "reschedule" ||
              (mode === "cancel" &&
                selected?.status ===
                  "confirmed")) && (
              <label className="block space-y-2 text-sm">
                <span>
                  {t(
                    "Motivo (opcional)",
                    "Reason (optional)",
                  )}
                </span>

                <textarea
                  className={fieldClass}
                  rows={3}
                  maxLength={1000}
                  value={reason}
                  onChange={(event) =>
                    setReason(
                      event.target.value,
                    )
                  }
                />
              </label>
            )}

            {mode === "notes" && (
              <label className="block space-y-2 text-sm">
                <span className="flex items-center gap-2">
                  <FileText size={16} />

                  {t(
                    "Notas internas de D/S Studio",
                    "D/S Studio internal notes",
                  )}
                </span>

                <textarea
                  className={fieldClass}
                  rows={7}
                  maxLength={5000}
                  value={notes}
                  onChange={(event) =>
                    setNotes(
                      event.target.value,
                    )
                  }
                />

                <p className="text-xs text-neutral-500">
                  {t(
                    "Estas notas no son visibles para el cliente.",
                    "These notes are not visible to the client.",
                  )}
                </p>
              </label>
            )}

            {error && (
              <p
                role="alert"
                className="text-sm text-red-600 dark:text-red-400"
              >
                {error}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={closeForm}
                className={buttonClass}
              >
                {t("Volver", "Back")}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={submitForm}
                className={
                  mode === "cancel"
                    ? dangerClass
                    : primaryClass
                }
              >
                {busy
                  ? t(
                      "Guardando...",
                      "Saving...",
                    )
                  : mode === "notes" ||
                      mode === "edit"
                    ? t(
                        "Guardar cambios",
                        "Save changes",
                      )
                    : t(
                        "Enviar solicitud",
                        "Submit request",
                      )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}