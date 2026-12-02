
"use client";

import {
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import {
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
} from "@/backend/tasks/actions";

type Status = "todo" | "in_progress" | "blocked" | "done";

type Task = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  assigned_to: string | null;
  due_on: string | null;
  completed_at: string | null;
  completed_by: string | null;
};

type Member = {
  id: string;
  full_name: string;
};

type TasksData = {
  lang: string;
  es: boolean;
  projectId: string;
  projectName: string;
  canManage: boolean;
  tasks: Task[];
  members: Member[];
  loadError: string | null;
};

type Editor = {
  title: string;
  description: string;
  assigned_to: string;
  due_on: string;
  status: Status;
};

type Confirmation = {
  message: string;
  action: () => Promise<void>;
};

const statuses: Status[] = [
  "todo",
  "in_progress",
  "blocked",
  "done",
];

const palette: Record<
  Status,
  { dot: string; badge: string; bar: string }
> = {
  todo: {
    dot: "bg-violet-500",
    badge:
      "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300",
    bar: "bg-violet-500",
  },
  in_progress: {
    dot: "bg-blue-500",
    badge:
      "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300",
    bar: "bg-blue-500",
  },
  blocked: {
    dot: "bg-amber-500",
    badge:
      "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  done: {
    dot: "bg-emerald-500",
    badge:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
    bar: "bg-emerald-500",
  },
};

const card =
  "min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111820] sm:p-6";

const field =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 disabled:opacity-50 dark:border-white/10 dark:bg-[#0B1018] dark:text-white dark:placeholder:text-slate-500";

const titlePattern =
  /^[\p{L}\p{N}\p{M}\s.,:;()¿?¡!\-_/+#&%]+$/u;

function blank(status: Status = "todo"): Editor {
  return {
    title: "",
    description: "",
    assigned_to: "",
    due_on: "",
    status,
  };
}

function fromTask(task: Task): Editor {
  return {
    title: task.title,
    description: task.description ?? "",
    assigned_to: task.assigned_to ?? "",
    due_on: task.due_on ?? "",
    status: statuses.includes(task.status as Status)
      ? (task.status as Status)
      : "todo",
  };
}

function dateText(date: string | null, es: boolean) {
  if (!date) return es ? "Sin fecha" : "No due date";

  const parsed = new Date(`${date}T12:00:00Z`);

  if (Number.isNaN(parsed.getTime())) return date;

  return new Intl.DateTimeFormat(
    es ? "es-CO" : "en-CA",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    },
  ).format(parsed);
}

function DateInput({
  value,
  onChange,
  es,
}: {
  value: string;
  onChange: (value: string) => void;
  es: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);

  return (
    <input
      ref={ref}
      type="date"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onClick={() => {
        try {
          ref.current?.showPicker?.();
        } catch {
          ref.current?.focus();
        }
      }}
      lang={es ? "es" : "en"}
      aria-label={es ? "Fecha límite" : "Due date"}
      className={field}
    />
  );
}

export default function TasksView({
  data,
}: {
  data: TasksData;
}) {
  const router = useRouter();

  const {
    lang,
    es,
    projectId,
    canManage,
    tasks,
    members,
    loadError,
  } = data;

  const [pending, startTransition] = useTransition();

  const [view, setView] = useState<"board" | "list">(
    "board",
  );
  const [search, setSearch] = useState("");
  const [assigneeFilter, setAssigneeFilter] =
    useState("all");
  const [statusFilter, setStatusFilter] =
    useState("all");
  const [dueFilter, setDueFilter] = useState("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(
    null,
  );
  const [draft, setDraft] = useState<Editor>(blank());
  const [confirm, setConfirm] =
    useState<Confirmation | null>(null);
  const [error, setError] = useState("");

  const names: Record<Status, string> = {
    todo: es ? "Por hacer" : "To do",
    in_progress: es ? "En progreso" : "In progress",
    blocked: es ? "Bloqueadas" : "Blocked",
    done: es ? "Completadas" : "Done",
  };

  const counts = useMemo(
    () => ({
      todo: tasks.filter((t) => t.status === "todo").length,
      in_progress: tasks.filter(
        (t) => t.status === "in_progress",
      ).length,
      blocked: tasks.filter(
        (t) => t.status === "blocked",
      ).length,
      done: tasks.filter((t) => t.status === "done").length,
    }),
    [tasks],
  );

  const progress = tasks.length
    ? Math.round((counts.done / tasks.length) * 100)
    : 0;

  const currentTask =
    tasks.find((task) => task.id === selected) ?? null;

  const now = new Date();

  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  const filtered = useMemo(
    () =>
      tasks.filter((task) => {
        const matchesText =
          `${task.title} ${task.description ?? ""}`
            .toLocaleLowerCase()
            .includes(search.toLocaleLowerCase());

        const matchesAssignee =
          assigneeFilter === "all" ||
          (assigneeFilter === "unassigned"
            ? !task.assigned_to
            : task.assigned_to === assigneeFilter);

        const matchesStatus =
          statusFilter === "all" ||
          task.status === statusFilter;

        const matchesDue =
          dueFilter === "all" ||
          (dueFilter === "overdue"
            ? !!task.due_on &&
              task.due_on < today &&
              task.status !== "done"
            : dueFilter === "no_date"
              ? !task.due_on
              : !!task.due_on && task.due_on >= today);

        return (
          matchesText &&
          matchesAssignee &&
          matchesStatus &&
          matchesDue
        );
      }),
    [
      tasks,
      search,
      assigneeFilter,
      statusFilter,
      dueFilter,
      today,
    ],
  );

  function assigneeName(id: string | null) {
    return (
      members.find((member) => member.id === id)
        ?.full_name ??
      (es ? "Sin asignar" : "Unassigned")
    );
  }

  function initials(name: string) {
    return (
      name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase() || "?"
    );
  }

  function formData(values: Editor, taskId?: string) {
    const form = new FormData();

    form.set("lang", lang);
    form.set("project_id", projectId);

    if (taskId) form.set("task_id", taskId);

    form.set("title", values.title.trim());
    form.set("description", values.description.trim());
    form.set("assigned_to", values.assigned_to);
    form.set("due_on", values.due_on);
    form.set("status", values.status);

    return form;
  }

  function valid(values: Editor) {
    const title = values.title.trim();

    if (
      !title ||
      title.length > 150 ||
      !titlePattern.test(title)
    ) {
      setError(
        es
          ? "El título debe tener entre 1 y 150 caracteres y solo puede contener letras, números y puntuación básica."
          : "Title must contain 1–150 characters using letters, numbers and basic punctuation.",
      );
      return false;
    }

    if (values.description.length > 2000) {
      setError(
        es
          ? "La descripción es demasiado larga."
          : "Description is too long.",
      );
      return false;
    }

    if (
      values.due_on &&
      !/^\d{4}-\d{2}-\d{2}$/.test(values.due_on)
    ) {
      setError(es ? "Fecha inválida." : "Invalid date.");
      return false;
    }

    setError("");
    return true;
  }

  function ask(
    message: string,
    action: () => Promise<void>,
  ) {
    setError("");
    setConfirm({ message, action });
  }

  function execute() {
    if (!confirm || pending) return;

    const job = confirm.action;
    setConfirm(null);

    startTransition(async () => {
      try {
        await job();
        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : es
              ? "Ocurrió un error."
              : "An error occurred.",
        );
      }
    });
  }

  function openCreate(status: Status = "todo") {
    setSelected(null);
    setDraft(blank(status));
    setCreateOpen(true);
    setError("");
  }

  function openTask(task: Task) {
    setSelected(task.id);
    setDraft(fromTask(task));
    setError("");
  }

  function requestCreate() {
    if (!canManage || !valid(draft)) return;

    const values = { ...draft };

    ask(
      es
        ? `¿Crear «${values.title}» para ${assigneeName(values.assigned_to)}?`
        : `Create “${values.title}” for ${assigneeName(values.assigned_to)}?`,
      async () => {
        await createTask(formData(values));
        setCreateOpen(false);
      },
    );
  }

  function requestSave() {
    if (!canManage || !currentTask || !valid(draft)) {
      return;
    }

    const taskId = currentTask.id;
    const values = { ...draft };

    ask(
      es
        ? `¿Guardar los cambios de «${values.title}»?`
        : `Save changes to “${values.title}”?`,
      async () => {
        await updateTask(formData(values, taskId));
        setSelected(null);
      },
    );
  }

  function requestStatus(task: Task, status: Status) {
    if (!canManage || status === task.status) return;

    const form = formData(fromTask(task), task.id);
    form.set("status", status);

    ask(
      es
        ? `¿Cambiar «${task.title}» a «${names[status]}»?`
        : `Change “${task.title}” to “${names[status]}”?`,
      async () => {
        await updateTaskStatus(form);

        if (selected === task.id) {
          setDraft((previous) => ({
            ...previous,
            status,
          }));
        }
      },
    );
  }

  function requestDelete(task: Task) {
    if (!canManage) return;

    const form = formData(fromTask(task), task.id);

    ask(
      es
        ? `¿Eliminar definitivamente «${task.title}»? Esta acción no se puede deshacer.`
        : `Permanently delete “${task.title}”? This cannot be undone.`,
      async () => {
        await deleteTask(form);
        setSelected(null);
      },
    );
  }

  function statusBadge(status: string) {
    const safe = statuses.includes(status as Status)
      ? (status as Status)
      : "todo";

    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${palette[safe].badge}`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${palette[safe].dot}`}
        />
        {names[safe]}
      </span>
    );
  }

  function taskCard(task: Task) {
    return (
      <button
        key={task.id}
        type="button"
        onClick={() => openTask(task)}
        className="group w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-blue-500 dark:border-white/10 dark:bg-[#111820] dark:hover:border-blue-500/40"
      >
        <div className="flex items-start justify-between gap-3">
          <h4 className="line-clamp-2 text-sm font-semibold leading-6 text-slate-900 dark:text-white">
            {task.title}
          </h4>
          <span className="text-slate-400 transition group-hover:text-blue-500">
            ↗
          </span>
        </div>

        {task.description && (
          <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {task.description}
          </p>
        )}

        <div className="mt-4 flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[10px] font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
            {initials(assigneeName(task.assigned_to))}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs text-slate-600 dark:text-slate-300">
            {assigneeName(task.assigned_to)}
          </span>
        </div>

        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-white/10">
          <span
            className={`text-xs ${
              task.due_on &&
              task.due_on < today &&
              task.status !== "done"
                ? "text-rose-500"
                : "text-slate-400"
            }`}
          >
            ◷ {dateText(task.due_on, es)}
          </span>
        </div>
      </button>
    );
  }

  function editorFields() {
    return (
      <div className="space-y-4">
        <div>
          <label
            htmlFor="task-title"
            className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            {es ? "Título" : "Title"} *
          </label>
          <input
            id="task-title"
            className={field}
            maxLength={150}
            value={draft.title}
            onChange={(event) =>
              setDraft((previous) => ({
                ...previous,
                title: event.target.value,
              }))
            }
            placeholder={
              es
                ? "Ej. Desarrollar catálogo"
                : "e.g. Build product catalog"
            }
          />
          <p className="mt-1 text-right text-xs text-slate-400">
            {draft.title.length}/150
          </p>
        </div>

        <div>
          <label
            htmlFor="task-description"
            className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            {es ? "Descripción" : "Description"}
          </label>
          <textarea
            id="task-description"
            className={`${field} min-h-24 resize-y`}
            rows={3}
            maxLength={2000}
            value={draft.description}
            onChange={(event) =>
              setDraft((previous) => ({
                ...previous,
                description: event.target.value,
              }))
            }
            placeholder={
              es
                ? "Describe lo que se debe hacer..."
                : "Describe what needs to be done..."
            }
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="task-assignee"
              className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              {es ? "Responsable" : "Assignee"}
            </label>
            <select
              id="task-assignee"
              className={field}
              value={draft.assigned_to}
              onChange={(event) =>
                setDraft((previous) => ({
                  ...previous,
                  assigned_to: event.target.value,
                }))
              }
            >
              <option value="">
                {es ? "Sin asignar" : "Unassigned"}
              </option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.full_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
              {es ? "Fecha límite" : "Due date"}
            </label>
            <DateInput
              es={es}
              value={draft.due_on}
              onChange={(value) =>
                setDraft((previous) => ({
                  ...previous,
                  due_on: value,
                }))
              }
            />
          </div>
        </div>

        {selected && (
          <div>
            <label
              htmlFor="task-status"
              className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              {es ? "Estado" : "Status"}
            </label>
            <select
              id="task-status"
              className={field}
              value={draft.status}
              onChange={(event) =>
                setDraft((previous) => ({
                  ...previous,
                  status: event.target.value as Status,
                }))
              }
            >
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {names[status]}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-5">
      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {es
            ? "No se pudieron cargar las tareas."
            : "Unable to load tasks."}
          <p className="mt-1 text-xs">{loadError}</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: es ? "Total de tareas" : "Total tasks",
            value: tasks.length,
            dot: "bg-violet-500",
          },
          {
            label: es ? "Por hacer" : "To do",
            value: counts.todo,
            dot: "bg-violet-500",
          },
          {
            label: es ? "En progreso" : "In progress",
            value: counts.in_progress,
            dot: "bg-blue-500",
          },
          {
            label: es ? "Completadas" : "Completed",
            value: counts.done,
            dot: "bg-emerald-500",
          },
        ].map((metric) => (
          <div key={metric.label} className={card}>
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${metric.dot}`}
              />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {metric.label}
              </p>
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
              {metric.value}
            </p>
          </div>
        ))}
      </div>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
              {es ? "Tareas y progreso" : "Tasks and progress"}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Organiza el trabajo y supervisa los entregables."
                : "Organize work and monitor deliverables."}
            </p>
          </div>

          <div className="w-full sm:w-64">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {counts.done}/{tasks.length}{" "}
                {es ? "completadas" : "completed"}
              </span>
              <strong className="text-sm text-slate-900 dark:text-white">
                {progress}%
              </strong>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-400 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-slate-200 p-1 dark:border-white/10">
            <button
              type="button"
              onClick={() => setView("board")}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                view === "board"
                  ? "bg-blue-600 text-white"
                  : "text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/5"
              }`}
            >
              ▦ {es ? "Tablero" : "Board"}
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                view === "list"
                  ? "bg-blue-600 text-white"
                  : "text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/5"
              }`}
            >
              ☷ {es ? "Lista" : "List"}
            </button>
          </div>

          <input
            aria-label={es ? "Buscar tareas" : "Search tasks"}
            className={`${field} flex-1 sm:min-w-44`}
            placeholder={
              es ? "Buscar tareas..." : "Search tasks..."
            }
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />

          {canManage && (
            <select
              aria-label={
                es ? "Filtrar responsable" : "Filter assignee"
              }
              className={`${field} w-full sm:w-auto`}
              value={assigneeFilter}
              onChange={(event) =>
                setAssigneeFilter(event.target.value)
              }
            >
              <option value="all">
                {es ? "Todos" : "Everyone"}
              </option>
              <option value="unassigned">
                {es ? "Sin asignar" : "Unassigned"}
              </option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.full_name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label={
              es ? "Filtrar estado" : "Filter status"
            }
            className={`${field} w-full sm:w-auto`}
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
          >
            <option value="all">
              {es ? "Todos los estados" : "All statuses"}
            </option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {names[status]}
              </option>
            ))}
          </select>

          {canManage && (
            <select
              aria-label={
                es ? "Filtrar fecha" : "Filter due date"
              }
              className={`${field} w-full sm:w-auto`}
              value={dueFilter}
              onChange={(event) =>
                setDueFilter(event.target.value)
              }
            >
              <option value="all">
                {es ? "Todas las fechas" : "All dates"}
              </option>
              <option value="overdue">
                {es ? "Vencidas" : "Overdue"}
              </option>
              <option value="upcoming">
                {es ? "Próximas" : "Upcoming"}
              </option>
              <option value="no_date">
                {es ? "Sin fecha" : "No date"}
              </option>
            </select>
          )}

          {canManage && (
            <button
              type="button"
              disabled={pending}
              onClick={() => openCreate()}
              className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              + {es ? "Nueva tarea" : "New task"}
            </button>
          )}
        </div>
      </section>

      {view === "board" ? (
        <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {statuses.map((status) => {
            const columnTasks = filtered.filter(
              (task) => task.status === status,
            );

            return (
              <section
                key={status}
                className="min-w-0 self-start rounded-[22px] border border-slate-200 bg-slate-50/80 p-4 dark:border-white/10 dark:bg-[#0D141D]"
              >
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${palette[status].dot}`}
                    />
                    <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {names[status]}
                    </h3>
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600 dark:bg-white/10 dark:text-slate-300">
                      {columnTasks.length}
                    </span>
                  </div>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openCreate(status)}
                      aria-label={
                        es ? "Crear tarea" : "Create task"
                      }
                      className="rounded-lg px-2 py-1 text-lg text-slate-400 transition hover:bg-slate-200 hover:text-blue-600 dark:hover:bg-white/10"
                    >
                      +
                    </button>
                  )}
                </div>

                <div className="max-h-[680px] space-y-3 overflow-y-auto pr-1">
                  {columnTasks.map(taskCard)}

                  {columnTasks.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-400 dark:border-white/10">
                      {es ? "Sin tareas" : "No tasks"}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <section className={`${card} overflow-hidden !p-0`}>
          <div className="divide-y divide-slate-100 dark:divide-white/10">
            {filtered.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => openTask(task)}
                className="flex w-full flex-wrap items-center gap-4 px-5 py-4 text-left transition hover:bg-slate-50 dark:hover:bg-white/5"
              >
                <span className="min-w-40 flex-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {task.title}
                </span>
                {statusBadge(task.status)}
                <span className="w-32 truncate text-xs text-slate-500 dark:text-slate-400">
                  {assigneeName(task.assigned_to)}
                </span>
                <span className="text-xs text-slate-400">
                  {dateText(task.due_on, es)}
                </span>
                <span className="text-slate-400">↗</span>
              </button>
            ))}

            {filtered.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {es
                  ? "No hay tareas con estos filtros."
                  : "No matching tasks."}
              </p>
            )}
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {pending && (
        <p className="text-xs text-blue-600 dark:text-blue-300">
          {es ? "Guardando cambios..." : "Saving changes..."}
        </p>
      )}

      {createOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !pending
            ) {
              setCreateOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={es ? "Nueva tarea" : "New task"}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[24px] border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#111820] sm:p-7"
          >
            <div className="mb-6 flex items-center justify-between">
              <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                {es ? "Nueva tarea" : "New task"}
              </h3>
              <button
                type="button"
                disabled={pending}
                onClick={() => setCreateOpen(false)}
                className="rounded-lg px-2 py-1 text-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                ×
              </button>
            </div>

            {editorFields()}

            {error && (
              <p className="mt-3 text-sm text-rose-500">
                {error}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={pending}
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                {es ? "Cancelar" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={requestCreate}
                className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                + {es ? "Crear tarea" : "Create task"}
              </button>
            </div>
          </div>
        </div>
      )}

      {currentTask && (
        <div
          className="fixed inset-0 z-[90] flex justify-end bg-black/60 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !pending
            ) {
              setSelected(null);
            }
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={
              es ? "Detalle de tarea" : "Task details"
            }
            className="h-full w-full max-w-lg overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#111820] sm:p-7"
          >
            <div className="mb-6 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-300">
                D/S Studio · Task
              </span>
              <button
                type="button"
                disabled={pending}
                onClick={() => setSelected(null)}
                className="rounded-lg px-2 py-1 text-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                ×
              </button>
            </div>

            <div className="mb-4">
              {statusBadge(currentTask.status)}
            </div>

            <h3 className="mb-6 text-xl font-semibold text-slate-900 dark:text-white">
              {currentTask.title}
            </h3>

            {canManage ? (
              editorFields()
            ) : (
              <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
                <p>{currentTask.description || "—"}</p>
                <p>
                  {es ? "Responsable" : "Assignee"}:{" "}
                  {assigneeName(currentTask.assigned_to)}
                </p>
                <p>
                  {es ? "Fecha límite" : "Due date"}:{" "}
                  {dateText(currentTask.due_on, es)}
                </p>
              </div>
            )}

            {currentTask.completed_at && (
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                ✓ {es ? "Completada" : "Completed"}:{" "}
                {new Date(
                  currentTask.completed_at,
                ).toLocaleString(es ? "es-CO" : "en-CA")}
              </div>
            )}

            {canManage && (
              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-white/10">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    requestDelete(currentTask)
                  }
                  className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"
                >
                  {es ? "Eliminar" : "Delete"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={requestSave}
                  className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {es ? "Guardar cambios" : "Save changes"}
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {confirm && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label={
              es ? "Confirmar acción" : "Confirm action"
            }
            className="w-full max-w-md rounded-[22px] border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#111820]"
          >
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              {es ? "Confirmar acción" : "Confirm action"}
            </h3>

            <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {confirm.message}
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={pending}
                onClick={() => setConfirm(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                {es ? "Cancelar" : "Cancel"}
              </button>

              <button
                type="button"
                disabled={pending}
                onClick={execute}
                className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {es ? "Confirmar" : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
