
"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import type {
  ProjectMeetingsData,
  MeetingWithDetails,
  MeetingProposal,
} from "@/backend/meetings/queries";

import {
  proposeMeeting,
  rescheduleMeeting,
  cancelMeeting,
  respondMeetingProposal,
} from "./actions";

type Props = {
  projectId: string;
  lang: "es" | "en";
  data: ProjectMeetingsData;
};

type Mode = "create" | "reschedule" | "cancel" | null;
type Filter = "all" | "pending" | "confirmed" | "closed";

const TECHNICAL_DURATION_MS = 60 * 60 * 1000;

export default function MeetingsWorkspace({
  projectId,
  lang,
  data,
}: Props) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();

  const [mode, setMode] = useState<Mode>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [meetingType, setMeetingType] =
    useState<"online" | "in_person">("online");

  const [location, setLocation] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [startAt, setStartAt] = useState("");
  const [reason, setReason] = useState("");

  const en = lang === "en";

  const t = (es: string, english: string) =>
    en ? english : es;

  const dateLocale = en ? "en-CA" : "es-CO";

  function formatDate(value: string | null) {
    if (!value) {
      return t("Sin fecha", "No date");
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return t("Fecha inválida", "Invalid date");
    }

    return new Intl.DateTimeFormat(dateLocale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  }

  function toIso(value: string) {
    if (!value.trim()) return null;

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? null
      : date.toISOString();
  }

  function openForm(nextMode: Mode, meetingId?: string) {
    setMode(nextMode);
    setSelected(meetingId ?? null);

    setError("");
    setSuccess("");

    setTitle("");
    setDescription("");
    setMeetingType("online");
    setLocation("");
    setMeetingUrl("");
    setStartAt("");
    setReason("");
  }

  function closeForm() {
    if (busy) return;

    setMode(null);
    setSelected(null);
    setError("");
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

      return ["cancelled", "rejected", "completed"].includes(
        meeting.status,
      );
    });
  }, [data.meetings, filter]);

  const proposalsByMeeting = useMemo(() => {
    const map = new Map<string, MeetingProposal[]>();

    for (const meeting of data.meetings) {
      map.set(meeting.id, meeting.proposals);
    }

    return map;
  }, [data.meetings]);

  const awaitingResponse = data.meetings.flatMap((meeting) =>
    meeting.proposals
      .filter(
        (proposal) =>
          proposal.status === "pending" &&
          proposal.proposed_by_side !== data.accessSide,
      )
      .map((proposal) => ({ meeting, proposal })),
  );

  function displaySchedule(meeting: MeetingWithDetails) {
    if (meeting.status === "confirmed") {
      return meeting.confirmed_start_at;
    }

    const pendingSchedule = meeting.proposals.find(
      (proposal) =>
        proposal.status === "pending" &&
        (proposal.proposal_type === "initial" ||
          proposal.proposal_type === "reschedule"),
    );

    return (
      pendingSchedule?.proposed_start_at ??
      meeting.confirmed_start_at
    );
  }

  function submitForm() {
    if (!mode || busy) return;

    setError("");
    setSuccess("");

    const currentMode = mode;
    const currentSelected = selected;

    startTransition(async () => {
      try {
        let start: string | null = null;
        let end: string | null = null;

        if (currentMode !== "cancel") {
          start = toIso(startAt);

          if (!start) {
            setError(
              t(
                "Selecciona una fecha y hora válidas.",
                "Select a valid date and time.",
              ),
            );
            return;
          }

          const startMs = new Date(start).getTime();

          // This validation runs only after the user submits.
          const currentTime = Date.now();

          if (startMs <= currentTime) {
            setError(
              t(
                "La reunión debe programarse para una fecha futura.",
                "The meeting must be scheduled for a future date.",
              ),
            );
            return;
          }

          // Technical end time required by the existing RPC.
          // It is not displayed as an agreed meeting duration.
          end = new Date(
            startMs + TECHNICAL_DURATION_MS,
          ).toISOString();
        }

        let result:
          | { ok: true; value: string }
          | { ok: false; error: string };

        if (currentMode === "create") {
          if (!title.trim()) {
            setError(
              t(
                "Escribe el título de la reunión.",
                "Enter a meeting title.",
              ),
            );
            return;
          }

          if (
            meetingType === "online" &&
            meetingUrl.trim() &&
            !/^https?:\/\//i.test(meetingUrl.trim())
          ) {
            setError(
              t(
                "Ingresa un enlace válido que comience con https://.",
                "Enter a valid link starting with https://.",
              ),
            );
            return;
          }

          result = await proposeMeeting(projectId, {
            title: title.trim(),
            description: description.trim(),
            meetingType,
            location:
              meetingType === "in_person"
                ? location.trim()
                : "",
            meetingUrl:
              meetingType === "online"
                ? meetingUrl.trim()
                : "",
            startAt: start!,
            endAt: end!,
          });
        } else if (
          currentMode === "reschedule" &&
          currentSelected
        ) {
          result = await rescheduleMeeting(
            currentSelected,
            start!,
            end!,
            reason.trim(),
          );
        } else if (
          currentMode === "cancel" &&
          currentSelected
        ) {
          result = await cancelMeeting(
            currentSelected,
            reason.trim(),
          );
        } else {
          setError(
            t(
              "No se pudo identificar la operación.",
              "Unable to identify the operation.",
            ),
          );
          return;
        }

        if (!result.ok) {
          setError(result.error);
          return;
        }

        setMode(null);
        setSelected(null);

        setSuccess(
          t(
            "Solicitud enviada correctamente.",
            "Request submitted successfully.",
          ),
        );

        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t(
                "Ocurrió un error inesperado.",
                "An unexpected error occurred.",
              ),
        );
      }
    });
  }

  function respond(proposalId: string, approve: boolean) {
    if (busy) return;

    setError("");
    setSuccess("");

    startTransition(async () => {
      try {
        const result = await respondMeetingProposal(
          proposalId,
          approve,
        );

        if (!result.ok) {
          setError(result.error);
          return;
        }

        setSuccess(
          approve
            ? t("Propuesta aprobada.", "Proposal approved.")
            : t("Propuesta rechazada.", "Proposal rejected."),
        );

        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : t(
                "Ocurrió un error inesperado.",
                "An unexpected error occurred.",
              ),
        );
      }
    });
  }

  function statusLabel(status: string) {
    const labels: Record<string, [string, string]> = {
      pending: ["Pendiente", "Pending"],
      confirmed: ["Confirmada", "Confirmed"],
      rejected: ["Rechazada", "Rejected"],
      cancelled: ["Cancelada", "Cancelled"],
      completed: ["Completada", "Completed"],
      approved: ["Aprobada", "Approved"],
    };

    const pair = labels[status];

    return pair
      ? en
        ? pair[1]
        : pair[0]
      : status;
  }

  function proposalLabel(type: string) {
    if (type === "initial") {
      return t("Nueva reunión", "New meeting");
    }

    if (type === "reschedule") {
      return t("Reprogramación", "Reschedule");
    }

    return t("Cancelación", "Cancellation");
  }

  const fieldClass =
    "w-full rounded-xl border border-black/10 bg-transparent px-3 py-2.5 text-sm outline-none focus:border-blue-500 dark:border-white/15";

  const buttonClass =
    "rounded-xl border border-black/10 px-4 py-2 text-sm font-medium transition hover:bg-black/5 disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/10";

  const primaryClass =
    "rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-7 px-4 py-6 text-neutral-900 dark:text-neutral-100 sm:px-6">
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
              "Coordina reuniones y administra propuestas del proyecto.",
              "Schedule meetings and manage project proposals.",
            )}
          </p>
        </div>

        <button
          type="button"
          className={primaryClass}
          onClick={() => openForm("create")}
        >
          + {t("Nueva reunión", "New meeting")}
        </button>
      </header>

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

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [
            t("Total de reuniones", "Total meetings"),
            data.meetings.length,
          ],
          [
            t("Confirmadas", "Confirmed"),
            data.meetings.filter(
              (meeting) => meeting.status === "confirmed",
            ).length,
          ],
          [
            t("Requieren respuesta", "Awaiting response"),
            awaitingResponse.length,
          ],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-2xl border border-black/10 p-5 dark:border-white/10"
          >
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              {label}
            </p>

            <p className="mt-2 text-3xl font-semibold">
              {value}
            </p>
          </div>
        ))}
      </div>

      {awaitingResponse.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">
            {t(
              "Propuestas por responder",
              "Proposals awaiting response",
            )}
          </h2>

          {awaitingResponse.map(({ meeting, proposal }) => (
            <div
              key={proposal.id}
              className="rounded-2xl border border-amber-300/50 bg-amber-50/40 p-5 dark:border-amber-700/40 dark:bg-amber-950/10"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                    {proposalLabel(proposal.proposal_type)}
                  </p>

                  <h3 className="font-semibold">
                    {meeting.title}
                  </h3>

                  {proposal.proposed_start_at && (
                    <p className="text-sm">
                      <strong>
                        {t(
                          "Fecha y hora:",
                          "Date and time:",
                        )}
                      </strong>{" "}
                      {formatDate(proposal.proposed_start_at)}
                    </p>
                  )}

                  {proposal.reason && (
                    <p className="text-sm text-neutral-600 dark:text-neutral-300">
                      {proposal.reason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      respond(proposal.id, false)
                    }
                    className={buttonClass}
                  >
                    {t("Rechazar", "Reject")}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      respond(proposal.id, true)
                    }
                    className={primaryClass}
                  >
                    {t("Aprobar", "Approve")}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {t("Todas las reuniones", "All meetings")}
          </h2>

          <div className="flex flex-wrap gap-2">
            {([
              ["all", t("Todas", "All")],
              ["pending", t("Pendientes", "Pending")],
              ["confirmed", t("Confirmadas", "Confirmed")],
              ["closed", t("Finalizadas", "Closed")],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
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
            <p className="font-medium">
              {t(
                "No hay reuniones para mostrar.",
                "No meetings to display.",
              )}
            </p>

            <p className="mt-2 text-sm text-neutral-500">
              {t(
                "Puedes proponer una nueva reunión desde el botón superior.",
                "You can propose a new meeting using the button above.",
              )}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredMeetings.map((meeting) => {
              const scheduledAt = displaySchedule(meeting);

              const pending = (
                proposalsByMeeting.get(meeting.id) ?? []
              ).filter(
                (proposal) =>
                  proposal.status === "pending",
              );

              return (
                <article
                  key={meeting.id}
                  className="space-y-4 rounded-2xl border border-black/10 p-5 dark:border-white/10"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-semibold">
                        {meeting.title}
                      </h3>

                      <p className="mt-1 text-xs text-neutral-500">
                        {meeting.meeting_type === "online"
                          ? t("En línea", "Online")
                          : t("Presencial", "In person")}
                      </p>
                    </div>

                    <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium dark:bg-neutral-800">
                      {statusLabel(meeting.status)}
                    </span>
                  </div>

                  {meeting.description && (
                    <p className="whitespace-pre-wrap text-sm text-neutral-600 dark:text-neutral-300">
                      {meeting.description}
                    </p>
                  )}

                  <div className="space-y-1 text-sm">
                    <p>
                      <strong>
                        {t(
                          "Fecha y hora:",
                          "Date and time:",
                        )}
                      </strong>{" "}
                      {formatDate(scheduledAt)}
                    </p>

                    {meeting.status === "pending" && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        {t(
                          "Horario propuesto, no confirmado.",
                          "Proposed time, not confirmed.",
                        )}
                      </p>
                    )}
                  </div>

                  {meeting.location && (
                    <p className="text-sm">
                      <strong>
                        {t("Lugar:", "Location:")}
                      </strong>{" "}
                      {meeting.location}
                    </p>
                  )}

                  {meeting.meeting_url &&
                    /^https?:\/\//i.test(
                      meeting.meeting_url,
                    ) && (
                      <a
                        href={meeting.meeting_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block text-sm font-medium text-blue-600 underline dark:text-blue-400"
                      >
                        {t(
                          "Abrir enlace de reunión",
                          "Open meeting link",
                        )}
                      </a>
                    )}

                  {pending.length > 0 && (
                    <div className="rounded-xl bg-neutral-100 p-3 text-sm dark:bg-neutral-800">
                      <p className="font-medium">
                        {t(
                          "Solicitudes pendientes",
                          "Pending requests",
                        )}
                        : {pending.length}
                      </p>

                      {pending.map((proposal) => (
                        <p
                          key={proposal.id}
                          className="mt-1 text-xs text-neutral-500 dark:text-neutral-400"
                        >
                          {proposalLabel(
                            proposal.proposal_type,
                          )}
                          {" · "}
                          {proposal.proposed_by_side ===
                          data.accessSide
                            ? t(
                                "Esperando a la otra parte",
                                "Waiting for the other side",
                              )
                            : t(
                                "Requiere tu respuesta",
                                "Requires your response",
                              )}
                        </p>
                      ))}
                    </div>
                  )}

                  {meeting.status === "confirmed" &&
                    pending.length === 0 && (
                      <div className="flex flex-wrap gap-2 border-t border-black/10 pt-4 dark:border-white/10">
                        <button
                          type="button"
                          className={buttonClass}
                          onClick={() =>
                            openForm(
                              "reschedule",
                              meeting.id,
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
                          className={buttonClass}
                          onClick={() =>
                            openForm(
                              "cancel",
                              meeting.id,
                            )
                          }
                        >
                          {t(
                            "Solicitar cancelación",
                            "Request cancellation",
                          )}
                        </button>
                      </div>
                    )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {mode && (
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
                  : mode === "reschedule"
                    ? t(
                        "Proponer nueva fecha",
                        "Propose new time",
                      )
                    : t(
                        "Solicitar cancelación",
                        "Request cancellation",
                      )}
              </h2>

              <button
                type="button"
                onClick={closeForm}
                disabled={busy}
                aria-label={t("Cerrar", "Close")}
                className={buttonClass}
              >
                ✕
              </button>
            </div>

            {mode === "create" && (
              <>
                <label className="block space-y-2 text-sm">
                  <span>
                    {t("Título", "Title")}
                  </span>

                  <input
                    className={fieldClass}
                    value={title}
                    maxLength={150}
                    onChange={(e) =>
                      setTitle(e.target.value)
                    }
                  />
                </label>

                <label className="block space-y-2 text-sm">
                  <span>
                    {t("Descripción", "Description")}
                  </span>

                  <textarea
                    className={fieldClass}
                    value={description}
                    maxLength={2000}
                    rows={3}
                    onChange={(e) =>
                      setDescription(e.target.value)
                    }
                  />
                </label>

                <label className="block space-y-2 text-sm">
                  <span>
                    {t("Modalidad", "Meeting type")}
                  </span>

                  <select
                    className={fieldClass}
                    value={meetingType}
                    onChange={(e) =>
                      setMeetingType(
                        e.target.value as
                          | "online"
                          | "in_person",
                      )
                    }
                  >
                    <option value="online">
                      {t("En línea", "Online")}
                    </option>

                    <option value="in_person">
                      {t("Presencial", "In person")}
                    </option>
                  </select>
                </label>

                {meetingType === "online" ? (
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
                      value={meetingUrl}
                      maxLength={2000}
                      onChange={(e) =>
                        setMeetingUrl(e.target.value)
                      }
                      placeholder="https://"
                    />
                  </label>
                ) : (
                  <label className="block space-y-2 text-sm">
                    <span>
                      {t("Lugar", "Location")}
                    </span>

                    <input
                      className={fieldClass}
                      value={location}
                      maxLength={500}
                      onChange={(e) =>
                        setLocation(e.target.value)
                      }
                    />
                  </label>
                )}
              </>
            )}

            {mode !== "cancel" && (
              <label className="block space-y-2 text-sm">
                <span>
                  {t(
                    "Fecha y hora de la reunión",
                    "Meeting date and time",
                  )}
                </span>

                <input
                  type="datetime-local"
                  className={fieldClass}
                  value={startAt}
                  onChange={(e) =>
                    setStartAt(e.target.value)
                  }
                  required
                />

                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {t(
                    "Selecciona cuándo comenzará la reunión.",
                    "Select when the meeting will begin.",
                  )}
                </p>
              </label>
            )}

            {mode !== "create" && (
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
                  onChange={(e) =>
                    setReason(e.target.value)
                  }
                />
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
                className={buttonClass}
                onClick={closeForm}
                disabled={busy}
              >
                {t("Volver", "Back")}
              </button>

              <button
                type="button"
                className={primaryClass}
                onClick={submitForm}
                disabled={
                  busy ||
                  (mode === "create" &&
                    !title.trim()) ||
                  (mode !== "cancel" &&
                    !startAt)
                }
              >
                {busy
                  ? t(
                      "Guardando...",
                      "Saving...",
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
