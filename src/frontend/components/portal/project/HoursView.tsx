
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  startTimeSession,
  pauseTimeSession,
  resumeTimeSession,
  saveTimeSession,
  addManualTimeEntry,
  type TimeSession,
} from "@/app/[lang]/portal/projects/[id]/hours/actions";

type Task = {
  id: string;
  title: string;
  status: string;
  assignedTo: string | null;
};

type Member = {
  id: string;
  name: string;
};

type Entry = {
  id: string;
  userId: string;
  taskId: string | null;
  hours: number;
  workedOn: string;
  description: string | null;
};

type HoursData = {
  es: boolean;
  projectId: string;
  projectName: string;
  userId: string;
  userName: string;
  tasks: Task[];
  members: Member[];
  entries: Entry[];
  activeSession: TimeSession | null;
  otherProjectSession: boolean;
  loadError: string | null;
};

const card =
  "min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111820] sm:p-6";

function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;

  return [h, m, s]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function formatHours(value: number) {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
}

function sessionSeconds(
  session: TimeSession | null,
  now: number,
) {
  if (!session) return 0;

  const accumulated = session.accumulatedSeconds;

  if (
    session.status !== "running" ||
    !session.runningSince
  ) {
    return accumulated;
  }

  const runningSince = Date.parse(session.runningSince);

  if (!Number.isFinite(runningSince)) {
    return accumulated;
  }

  return (
    accumulated +
    Math.max(0, Math.floor((now - runningSince) / 1000))
  );
}

export default function HoursView({
  data,
}: {
  data: HoursData;
}) {
  const router = useRouter();
  const { es } = data;

  const [session, setSession] = useState<TimeSession | null>(
    data.activeSession,
  );

  const [selectedTaskId, setSelectedTaskId] = useState(
    data.activeSession?.projectId === data.projectId
      ? data.activeSession.taskId
      : "",
  );

  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    data.loadError,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [manualTaskId, setManualTaskId] = useState("");
  const [manualDate, setManualDate] = useState(() => {
    const date = new Date();
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 10);
  });
  const [manualHours, setManualHours] = useState("");
  const [manualDescription, setManualDescription] = useState("");
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualMessage, setManualMessage] = useState<string | null>(null);

  useEffect(() => {
    setSession(data.activeSession);
  }, [data.activeSession]);

  useEffect(() => {
    if (
      data.activeSession?.projectId === data.projectId
    ) {
      setSelectedTaskId(data.activeSession.taskId);
    }
  }, [data.activeSession, data.projectId]);

  useEffect(() => {
    if (session?.status !== "running") return;

    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(interval);
  }, [session?.status]);

  const availableTasks = useMemo(
    () =>
      data.tasks
        .filter(
          (task) =>
            task.assignedTo === data.userId &&
            ["todo", "in_progress"].includes(task.status),
        )
        .sort((a, b) => {
          if (
            a.status === "in_progress" &&
            b.status !== "in_progress"
          ) {
            return -1;
          }

          if (
            b.status === "in_progress" &&
            a.status !== "in_progress"
          ) {
            return 1;
          }

          return a.title.localeCompare(b.title);
        }),
    [data.tasks, data.userId],
  );

  const selectedTask = data.tasks.find(
    (task) => task.id === selectedTaskId,
  );

  const activeInThisProject =
    session?.projectId === data.projectId &&
    session.status !== "completed";

  const activeElsewhere =
    !!session &&
    session.projectId !== data.projectId &&
    session.status !== "completed";

  const elapsed = sessionSeconds(
    activeInThisProject ? session : null,
    now,
  );

  const teamHours = data.entries.reduce(
    (sum, entry) => sum + entry.hours,
    0,
  );

  const myHours = data.entries
    .filter((entry) => entry.userId === data.userId)
    .reduce((sum, entry) => sum + entry.hours, 0);

  const memberStats = useMemo(() => {
    const members = [...data.members];

    if (!members.some((member) => member.id === data.userId)) {
      members.push({
        id: data.userId,
        name: data.userName,
      });
    }

    return members.map((member) => ({
      ...member,
      hours: data.entries
        .filter((entry) => entry.userId === member.id)
        .reduce((sum, entry) => sum + entry.hours, 0),
    }));
  }, [
    data.members,
    data.entries,
    data.userId,
    data.userName,
  ]);

  const maxHours = Math.max(
    1,
    ...memberStats.map((member) => member.hours),
  );

  const taskHours = data.entries
    .filter((entry) => entry.taskId === selectedTaskId)
    .reduce((sum, entry) => sum + entry.hours, 0);

  const entries = useMemo(
    () =>
      [...data.entries].sort(
        (a, b) =>
          new Date(b.workedOn).getTime() -
          new Date(a.workedOn).getTime(),
      ),
    [data.entries],
  );

  async function runAction(
    operation: "start" | "pause" | "resume" | "save",
  ) {
    if (busy || data.loadError) return;

    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      let result;

      if (operation === "start") {
        if (!selectedTaskId) {
          throw new Error(
            es ? "Selecciona una tarea." : "Select a task.",
          );
        }

        result = await startTimeSession(
          data.projectId,
          selectedTaskId,
        );
      } else {
        if (!session || !activeInThisProject) {
          throw new Error(
            es
              ? "No hay una sesión activa en este proyecto."
              : "No active session in this project.",
          );
        }

        if (operation === "pause") {
          result = await pauseTimeSession(
            data.projectId,
            session.id,
          );
        } else if (operation === "resume") {
          result = await resumeTimeSession(
            data.projectId,
            session.id,
          );
        } else {
          result = await saveTimeSession(
            data.projectId,
            session.id,
          );
        }
      }

      if (!result.ok) {
        throw new Error(result.error);
      }

      const nextSession = result.session;

      setNow(Date.now());

      if (nextSession.status === "completed") {
        setSession(null);
        setSelectedTaskId("");

        setMessage(
          es
            ? "Avance guardado correctamente en Supabase."
            : "Progress saved successfully in Supabase.",
        );
      } else {
        setSession(nextSession);

        setSelectedTaskId(nextSession.taskId);

        setMessage(
          operation === "start"
            ? es
              ? "Cronómetro iniciado."
              : "Timer started."
            : operation === "pause"
              ? es
                ? "Cronómetro pausado."
                : "Timer paused."
              : es
                ? "Cronómetro reanudado."
                : "Timer resumed.",
        );
      }

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : es
            ? "No se pudo completar la operación."
            : "Unable to complete the operation.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveManualEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (manualBusy || data.loadError) return;

    setManualError(null);
    setManualMessage(null);

    const hours = Number(manualHours);
    const selected = availableTasks.some((task) => task.id === manualTaskId);
    const validHours =
      manualHours.trim() !== "" &&
      Number.isFinite(hours) &&
      hours >= 0.01 &&
      hours <= 24 &&
      Math.abs(hours * 100 - Math.round(hours * 100)) < 0.000001;

    if (!selected) {
      setManualError(es ? "Selecciona una tarea propia disponible." : "Select an available assigned task.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(manualDate)) {
      setManualError(es ? "Selecciona una fecha válida." : "Select a valid date.");
      return;
    }
    const today = new Date();
    const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60_000)
      .toISOString().slice(0, 10);
    if (manualDate > localToday) {
      setManualError(es ? "No puedes registrar horas futuras." : "Future dates are not allowed.");
      return;
    }
    if (!validHours) {
      setManualError(es ? "Ingresa entre 0.01 y 24 horas, con máximo dos decimales." : "Enter 0.01 to 24 hours, with up to two decimals.");
      return;
    }
    if (manualDescription.trim().length > 500) {
      setManualError(es ? "La descripción no puede superar 500 caracteres." : "Description cannot exceed 500 characters.");
      return;
    }

    setManualBusy(true);
    try {
      const result = await addManualTimeEntry(
        data.projectId,
        manualTaskId,
        manualDate,
        hours,
        manualDescription,
      );
      if (!result.ok) throw new Error(result.error);
      setManualHours("");
      setManualDescription("");
      setManualTaskId("");
      setManualMessage(es ? "Horas manuales guardadas correctamente." : "Manual hours saved successfully.");
      router.refresh();
    } catch (err) {
      setManualError(err instanceof Error ? err.message : es ? "No se pudo guardar el registro." : "Unable to save the entry.");
    } finally {
      setManualBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: es
              ? "Mis horas registradas"
              : "My recorded hours",
            value: `${formatHours(myHours)} h`,
            detail: es
              ? "Guardadas en Supabase"
              : "Saved in Supabase",
          },
          {
            label: es ? "Horas del equipo" : "Team hours",
            value: `${formatHours(teamHours)} h`,
            detail: es
              ? "Total del proyecto"
              : "Project total",
          },
          {
            label: es
              ? "Mis tareas abiertas"
              : "My open tasks",
            value: String(availableTasks.length),
            detail: es
              ? "Por hacer o en progreso"
              : "To do or in progress",
          },
          {
            label: es ? "Integrantes" : "Members",
            value: String(memberStats.length),
            detail: es
              ? "Equipo del proyecto"
              : "Project team",
          },
        ].map((metric) => (
          <div key={metric.label} className={card}>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {metric.label}
            </p>

            <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
              {metric.value}
            </p>

            <p className="mt-2 text-xs text-slate-400">
              {metric.detail}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <section className={card}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
                {es
                  ? "Cronómetro de trabajo"
                  : "Work timer"}
              </h2>

              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {es
                  ? "Registra el tiempo dedicado a tus tareas."
                  : "Track time spent on your tasks."}
              </p>
            </div>

            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              {es ? "Conectado a Supabase" : "Supabase connected"}
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {message && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              {message}
            </div>
          )}

          {activeElsewhere && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
              {es
                ? "Tienes un cronómetro abierto en otro proyecto. Debes cerrarlo desde ese proyecto antes de iniciar uno nuevo."
                : "You have an open timer in another project. Close it there before starting a new one."}
            </div>
          )}

          <div className="mt-6">
            <label
              htmlFor="hours-task"
              className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              {es
                ? "Selecciona tu tarea"
                : "Select your task"}
            </label>

            <select
              id="hours-task"
              value={selectedTaskId}
              disabled={
                busy ||
                activeInThisProject ||
                activeElsewhere ||
                !!data.loadError
              }
              onChange={(event) =>
                setSelectedTaskId(event.target.value)
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-violet-500 disabled:opacity-60 dark:border-white/10 dark:bg-[#0B1018] dark:text-white"
            >
              <option value="">
                {es
                  ? "Seleccionar tarea..."
                  : "Select task..."}
              </option>

              {availableTasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                  {task.status === "in_progress"
                    ? es
                      ? " · En progreso"
                      : " · In progress"
                    : es
                      ? " · Por hacer"
                      : " · To do"}
                </option>
              ))}

              {activeInThisProject &&
                selectedTask &&
                !availableTasks.some(
                  (task) => task.id === selectedTask.id,
                ) && (
                  <option value={selectedTask.id}>
                    {selectedTask.title}
                  </option>
                )}
            </select>

            {availableTasks.length === 0 &&
              !activeInThisProject && (
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                  {es
                    ? "No tienes tareas disponibles asignadas."
                    : "You have no available assigned tasks."}
                </p>
              )}
          </div>

          <div className="mt-7 rounded-[22px] bg-slate-50 px-5 py-8 text-center dark:bg-[#0B1018]">
            <div className="mb-3 flex items-center justify-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  session?.status === "running" &&
                  activeInThisProject
                    ? "bg-emerald-500"
                    : session?.status === "paused" &&
                        activeInThisProject
                      ? "bg-amber-500"
                      : "bg-slate-400"
                }`}
              />

              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {!activeInThisProject
                  ? es
                    ? "Listo para iniciar"
                    : "Ready to start"
                  : session?.status === "running"
                    ? es
                      ? "En ejecución"
                      : "Running"
                    : es
                      ? "En pausa"
                      : "Paused"}
              </span>
            </div>

            <p className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-slate-950 dark:text-white sm:text-5xl">
              {formatDuration(elapsed)}
            </p>

            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              {selectedTask?.title ??
                (es
                  ? "Sin tarea seleccionada"
                  : "No task selected")}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            {!activeInThisProject ? (
              <button
                type="button"
                onClick={() => runAction("start")}
                disabled={
                  busy ||
                  !selectedTaskId ||
                  activeElsewhere ||
                  !!data.loadError
                }
                className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy
                  ? es
                    ? "Procesando..."
                    : "Processing..."
                  : es
                    ? "Iniciar"
                    : "Start"}
              </button>
            ) : session?.status === "running" ? (
              <button
                type="button"
                onClick={() => runAction("pause")}
                disabled={busy}
                className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-40 dark:bg-slate-700"
              >
                {es ? "Pausar" : "Pause"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => runAction("resume")}
                disabled={busy}
                className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:opacity-40"
              >
                {es ? "Reanudar" : "Resume"}
              </button>
            )}

            {activeInThisProject && (
              <button
                type="button"
                onClick={() => runAction("save")}
                disabled={busy || elapsed < 1}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
              >
                {es ? "Guardar avance" : "Save progress"}
              </button>
            )}
          </div>

          <p className="mt-5 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {es
              ? "El cronómetro se almacena en Supabase. Puedes cerrar esta página y regresar después. Guardar avance no completa la tarea."
              : "The timer is stored in Supabase. You can leave this page and return later. Saving progress does not complete the task."}
          </p>

          {selectedTaskId && (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Horas guardadas en esta tarea:"
                : "Saved hours on this task:"}{" "}
              <strong className="text-slate-900 dark:text-white">
                {formatHours(taskHours)} h
              </strong>
            </p>
          )}
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            {es
              ? "Horas por integrante"
              : "Hours by member"}
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {es
              ? "Distribución del tiempo registrado."
              : "Distribution of recorded time."}
          </p>

          <div className="mt-7 space-y-6">
            {memberStats.map((member) => (
              <div key={member.id}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                    {member.name}
                    {member.id === data.userId
                      ? es
                        ? " (tú)"
                        : " (you)"
                      : ""}
                  </span>

                  <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatHours(member.hours)} h
                  </span>
                </div>

                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-violet-500 transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        (member.hours / maxHours) * 100,
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 rounded-2xl bg-slate-50 p-4 dark:bg-[#0B1018]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {es
                ? "Total registrado del proyecto"
                : "Total recorded project time"}
            </p>

            <p className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">
              {formatHours(teamHours)} h
            </p>

            <p className="mt-1 text-xs text-slate-400">
              {es
                ? "No incluye cronómetros todavía abiertos."
                : "Does not include timers that are still open."}
            </p>
          </div>
        </section>
      </div>

      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
              {es ? "Registro manual de horas" : "Manual time entry"}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Registra trabajo realizado sin utilizar el cronómetro. Solo puedes registrar tus propias tareas."
                : "Log work completed without the timer. You can only log your own assigned tasks."}
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
            {es ? "Registro adicional" : "Additional entry"}
          </span>
        </div>

        {manualError && (
          <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
            {manualError}
          </div>
        )}
        {manualMessage && (
          <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
            {manualMessage}
          </div>
        )}

        <form onSubmit={saveManualEntry} className="mt-6 space-y-5">
          <div>
            <label htmlFor="manual-task" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              {es ? "Tarea asignada" : "Assigned task"}
            </label>
            <select
              id="manual-task"
              required
              value={manualTaskId}
              onChange={(event) => setManualTaskId(event.target.value)}
              disabled={manualBusy || !!data.loadError || availableTasks.length === 0}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 disabled:opacity-60 dark:border-white/10 dark:bg-[#0B1018] dark:text-white"
            >
              <option value="">{es ? "Seleccionar tarea..." : "Select task..."}</option>
              {availableTasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title} · {task.status === "in_progress" ? (es ? "En progreso" : "In progress") : (es ? "Por hacer" : "To do")}
                </option>
              ))}
            </select>
            {availableTasks.length === 0 && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {es ? "Necesitas una tarea asignada en estado Por hacer o En progreso." : "You need an assigned task in To do or In progress status."}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="manual-date" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {es ? "Fecha de trabajo" : "Work date"}
              </label>
              <input
                id="manual-date"
                type="date"
                required
                value={manualDate}
                max={new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10)}
                onChange={(event) => setManualDate(event.target.value)}
                disabled={manualBusy}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 disabled:opacity-60 dark:border-white/10 dark:bg-[#0B1018] dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="manual-hours" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                {es ? "Horas trabajadas" : "Hours worked"}
              </label>
              <input
                id="manual-hours"
                type="number"
                required
                min="0.01"
                max="24"
                step="0.01"
                inputMode="decimal"
                placeholder="1.50"
                value={manualHours}
                onChange={(event) => setManualHours(event.target.value)}
                disabled={manualBusy}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 disabled:opacity-60 dark:border-white/10 dark:bg-[#0B1018] dark:text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="manual-description" className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              {es ? "Descripción del trabajo (opcional)" : "Work description (optional)"}
            </label>
            <textarea
              id="manual-description"
              rows={3}
              maxLength={500}
              value={manualDescription}
              onChange={(event) => setManualDescription(event.target.value)}
              disabled={manualBusy}
              placeholder={es ? "Ej. Revisión de diseño y ajustes..." : "e.g. Design review and adjustments..."}
              className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 disabled:opacity-60 dark:border-white/10 dark:bg-[#0B1018] dark:text-white"
            />
            <p className="mt-1 text-right text-xs text-slate-400">{manualDescription.length}/500</p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-50 p-4 dark:bg-[#0B1018]">
            <p className="max-w-xl text-xs leading-5 text-slate-500 dark:text-slate-400">
              {es
                ? "Estas horas se suman al historial del proyecto. No cambian el estado de la tarea ni el reparto económico."
                : "These hours are added to project history. They do not change task status or revenue allocation."}
            </p>
            <button
              type="submit"
              disabled={manualBusy || !!data.loadError || availableTasks.length === 0}
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {manualBusy ? (es ? "Guardando..." : "Saving...") : (es ? "Guardar horas manuales" : "Save manual hours")}
            </button>
          </div>
        </form>
      </section>

      <section className={card}>
        <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
          {es ? "Historial de tiempo" : "Time history"}
        </h2>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {es
            ? "Registros guardados en Supabase."
            : "Records saved in Supabase."}
        </p>

        <div className="mt-6 space-y-3">
          {entries.map((entry) => {
            const member = memberStats.find(
              (item) => item.id === entry.userId,
            );

            const task = data.tasks.find(
              (item) => item.id === entry.taskId,
            );

            return (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 dark:border-white/10"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {task?.title ??
                      entry.description ??
                      (es
                        ? "Registro de trabajo"
                        : "Work entry")}
                  </p>

                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {member?.name ??
                      (es ? "Integrante" : "Member")}
                    {" · "}
                    {entry.workedOn}
                  </p>
                </div>

                <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatHours(entry.hours)} h
                </span>
              </div>
            );
          })}

          {entries.length === 0 && (
            <p className="rounded-2xl bg-slate-50 p-6 text-center text-sm text-slate-500 dark:bg-[#0B1018]">
              {es
                ? "Todavía no hay horas registradas."
                : "No recorded hours yet."}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
