"use client";

import {
  useMemo,
  useState,
  useTransition,
  type FormEvent,
} from "react";

import { useRouter } from "next/navigation";

import {
  Plus,
  Search,
  LayoutGrid,
  List,
  Pencil,
  X,
  Clock,
  Circle,
  CircleCheck,
  AlertCircle,
  LoaderCircle,
  UserRound,
  CheckCircle2,
} from "lucide-react";

import {
  createTask,
  updateTask,
  updateTaskStatus,
} from "@/backend/tasks/actions";

import type { Database } from "@/shared/types/database.types";

type TaskStatus = Database["public"]["Enums"]["task_status"];
type TaskPriority = Database["public"]["Enums"]["task_priority"];

type Task = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
};

type Member = {
  id: string;
  full_name: string;
};

type Props = {
  data: {
    lang: string;
    es: boolean;
    projectId: string;
    projectName: string;
    canManage: boolean;
    tasks: Task[];
    members: Member[];
    loadError: string | null;
  };
};

const statuses: TaskStatus[] = [
  "todo",
  "in_progress",
  "blocked",
  "done",
];

const priorities: TaskPriority[] = [
  "low",
  "medium",
  "high",
  "urgent",
];

const statusConfig = {
  todo: {
    es: "Pendiente",
    en: "To do",
    icon: Circle,
    dot: "bg-slate-400",
    color: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  },
  in_progress: {
    es: "En progreso",
    en: "In progress",
    icon: Clock,
    dot: "bg-blue-500",
    color: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  blocked: {
    es: "Bloqueada",
    en: "Blocked",
    icon: AlertCircle,
    dot: "bg-rose-500",
    color: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  done: {
    es: "Completada",
    en: "Completed",
    icon: CircleCheck,
    dot: "bg-emerald-500",
    color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
};

const priorityConfig = {
  low: {
    es: "Baja",
    en: "Low",
    color: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  },
  medium: {
    es: "Media",
    en: "Medium",
    color: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  high: {
    es: "Alta",
    en: "High",
    color: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  urgent: {
    es: "Urgente",
    en: "Urgent",
    color: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
};

const panel =
  "min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#151E2B]";

const fieldClass =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 disabled:opacity-50 dark:border-white/10 dark:bg-[#101826] dark:text-white";

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function StatusBadge({
  status,
  es,
}: {
  status: TaskStatus;
  es: boolean;
}) {
  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${config.color}`}
    >
      <Icon className="h-3 w-3" />
      {es ? config.es : config.en}
    </span>
  );
}

function PriorityBadge({
  priority,
  es,
}: {
  priority: TaskPriority;
  es: boolean;
}) {
  const config = priorityConfig[priority];

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${config.color}`}
    >
      {es ? config.es : config.en}
    </span>
  );
}

function TaskCard({
  task,
  members,
  es,
  canManage,
  pending,
  onEdit,
  onStatusChange,
}: {
  task: Task;
  members: Member[];
  es: boolean;
  canManage: boolean;
  pending: boolean;
  onEdit: () => void;
  onStatusChange: (status: TaskStatus) => void;
}) {
  const assignee = members.find(
    (member) => member.id === task.assigned_to,
  );

  const assigneeName =
    assignee?.full_name ??
    (task.assigned_to
      ? es
        ? "Miembro asignado"
        : "Assigned member"
      : es
        ? "Sin asignar"
        : "Unassigned");

  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-blue-400/40 dark:border-white/10 dark:bg-[#151E2B]">
      <div className="flex items-start justify-between gap-2">
        <PriorityBadge priority={task.priority} es={es} />

        {canManage && (
          <button
            type="button"
            onClick={onEdit}
            disabled={pending}
            aria-label={es ? "Editar tarea" : "Edit task"}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-blue-600 disabled:opacity-50 dark:hover:bg-white/10"
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}
      </div>

      <h3 className="mt-3 break-words text-sm font-semibold">
        {task.title}
      </h3>

      {task.description && (
        <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {task.description}
        </p>
      )}

      <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-white/10">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-[10px] font-bold text-blue-600 dark:text-blue-300">
          {assignee ? (
            initials(assignee.full_name)
          ) : (
            <UserRound className="h-4 w-4" />
          )}
        </div>

        <span className="min-w-0 truncate text-xs text-slate-500 dark:text-slate-400">
          {assigneeName}
        </span>
      </div>

      {canManage && (
        <select
          value={task.status}
          disabled={pending}
          aria-label={es ? "Cambiar estado" : "Change status"}
          onChange={(event) => {
            const nextStatus = statuses.find(
              (status) => status === event.target.value,
            );

            if (nextStatus) {
              onStatusChange(nextStatus);
            }
          }}
          className={`${fieldClass} mt-3 text-xs`}
        >
          {statuses.map((status) => (
            <option key={status} value={status}>
              {es
                ? statusConfig[status].es
                : statusConfig[status].en}
            </option>
          ))}
        </select>
      )}
    </article>
  );
}

export default function TasksView({ data }: Props) {
  const {
    lang,
    es,
    projectId,
    projectName,
    canManage,
    tasks,
    members,
    loadError,
  } = data;

  const router = useRouter();

  const [pending, startTransition] = useTransition();

  const [view, setView] = useState<"board" | "list">("board");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [memberFilter, setMemberFilter] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [initialStatus, setInitialStatus] =
    useState<TaskStatus>("todo");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();

    return tasks.filter((task) => {
      const matchesSearch =
        !query ||
        task.title.toLowerCase().includes(query) ||
        (task.description ?? "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "all" ||
        task.status === statusFilter;

      const matchesPriority =
        priorityFilter === "all" ||
        task.priority === priorityFilter;

      const matchesMember =
        memberFilter === "all" ||
        (memberFilter === "unassigned"
          ? !task.assigned_to
          : task.assigned_to === memberFilter);

      return (
        matchesSearch &&
        matchesStatus &&
        matchesPriority &&
        matchesMember
      );
    });
  }, [
    tasks,
    search,
    statusFilter,
    priorityFilter,
    memberFilter,
  ]);

  const completed = tasks.filter(
    (task) => task.status === "done",
  ).length;

  const progress = tasks.length
    ? Math.round((completed / tasks.length) * 100)
    : 0;

  function openCreate(status: TaskStatus = "todo") {
    setEditingTask(null);
    setInitialStatus(status);
    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function openEdit(task: Task) {
    setEditingTask(task);
    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function closeModal() {
    if (pending) return;

    setModalOpen(false);
    setEditingTask(null);
    setError("");
  }

  function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canManage || pending) return;

    const form = new FormData(event.currentTarget);

    setError("");
    setSuccess("");

    startTransition(async () => {
      try {
        if (editingTask) {
          await updateTask(form);
        } else {
          await createTask(form);
        }

        setModalOpen(false);
        setEditingTask(null);

        setSuccess(
          es
            ? "Tarea guardada correctamente."
            : "Task saved successfully.",
        );

        router.refresh();
      } catch {
        setError(
          es
            ? "No se pudieron guardar todos los cambios. Actualiza los datos antes de volver a intentarlo."
            : "Unable to save all changes. Refresh the data before trying again.",
        );

        router.refresh();
      }
    });
  }

  function changeStatus(task: Task, status: TaskStatus) {
    if (!canManage || pending || task.status === status) {
      return;
    }

    const form = new FormData();

    form.set("lang", lang);
    form.set("project_id", projectId);
    form.set("task_id", task.id);
    form.set("status", status);

    setError("");
    setSuccess("");

    startTransition(async () => {
      try {
        await updateTaskStatus(form);

        setSuccess(
          es
            ? "Estado actualizado."
            : "Status updated.",
        );

        router.refresh();
      } catch {
        setError(
          es
            ? "No se pudo actualizar el estado."
            : "Unable to update status.",
        );

        router.refresh();
      }
    });
  }

  if (loadError) {
    return (
      <section className={panel}>
        <div
          role="alert"
          className="flex items-center gap-3 text-sm text-rose-600 dark:text-rose-300"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          {loadError}
        </div>
      </section>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      {/* HEADER */}

      <section className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600 dark:text-blue-400">
              D/S Studio · {projectName}
            </p>

            <h1 className="mt-2 text-2xl font-semibold tracking-tight">
              {es ? "Tareas del proyecto" : "Project tasks"}
            </h1>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Organización, prioridades y seguimiento del trabajo."
                : "Organization, priorities and work progress."}
            </p>
          </div>

          {canManage && (
            <button
              type="button"
              disabled={pending}
              onClick={() => openCreate()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {es ? "Nueva tarea" : "New task"}
            </button>
          )}
        </div>

        {/* PROGRESS */}

        <div className="mt-6 rounded-2xl bg-slate-50 p-4 dark:bg-[#101826]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">
              {es ? "Progreso general" : "Overall progress"}
            </p>

            <p className="text-lg font-semibold text-blue-600 dark:text-blue-300">
              {progress}%
            </p>
          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>

          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {completed} / {tasks.length}{" "}
            {es ? "tareas completadas" : "tasks completed"}
          </p>
        </div>

        {/* STATUS SUMMARY */}

        <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {statuses.map((status) => {
            const config = statusConfig[status];
            const Icon = config.icon;

            return (
              <div
                key={status}
                className="rounded-xl border border-slate-200 p-4 dark:border-white/10"
              >
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg ${config.color}`}
                >
                  <Icon className="h-4 w-4" />
                </div>

                <p className="mt-3 text-2xl font-semibold">
                  {
                    tasks.filter(
                      (task) => task.status === status,
                    ).length
                  }
                </p>

                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {es ? config.es : config.en}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FILTERS */}

      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={es ? "Buscar tareas..." : "Search tasks..."}
              className={`${fieldClass} pl-10`}
            />
          </div>

          <div className="flex rounded-xl border border-slate-200 p-1 dark:border-white/10">
            <button
              type="button"
              onClick={() => setView("board")}
              aria-label={es ? "Tablero" : "Board"}
              aria-pressed={view === "board"}
              className={`rounded-lg p-2.5 ${
                view === "board"
                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-300"
                  : "text-slate-400"
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setView("list")}
              aria-label={es ? "Lista" : "List"}
              aria-pressed={view === "list"}
              className={`rounded-lg p-2.5 ${
                view === "list"
                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-300"
                  : "text-slate-400"
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className={fieldClass}
            aria-label={es ? "Filtrar estado" : "Filter status"}
          >
            <option value="all">
              {es ? "Todos los estados" : "All statuses"}
            </option>

            {statuses.map((status) => (
              <option key={status} value={status}>
                {es
                  ? statusConfig[status].es
                  : statusConfig[status].en}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value)}
            className={fieldClass}
            aria-label={es ? "Filtrar prioridad" : "Filter priority"}
          >
            <option value="all">
              {es ? "Todas las prioridades" : "All priorities"}
            </option>

            {priorities.map((priority) => (
              <option key={priority} value={priority}>
                {es
                  ? priorityConfig[priority].es
                  : priorityConfig[priority].en}
              </option>
            ))}
          </select>

          <select
            value={memberFilter}
            onChange={(event) => setMemberFilter(event.target.value)}
            className={fieldClass}
            aria-label={es ? "Filtrar responsable" : "Filter assignee"}
          >
            <option value="all">
              {es ? "Todos los responsables" : "All assignees"}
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
        </div>
      </section>

      {/* FEEDBACK */}

      {error && !modalOpen && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {success}
        </div>
      )}

      {/* KANBAN */}

      {view === "board" ? (
        <div className="grid min-w-0 gap-4 md:grid-cols-2 2xl:grid-cols-4">
          {statuses
            .filter(
              (status) =>
                statusFilter === "all" ||
                status === statusFilter,
            )
            .map((status) => {
              const columnTasks = filteredTasks.filter(
                (task) => task.status === status,
              );

              const config = statusConfig[status];

              return (
                <section
                  key={status}
                  className="min-w-0 rounded-2xl border border-slate-200 bg-slate-100/70 p-3 dark:border-white/10 dark:bg-[#101826]"
                >
                  <div className="mb-4 flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${config.dot}`}
                      />

                      <h2 className="text-sm font-semibold">
                        {es ? config.es : config.en}
                      </h2>

                      <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[10px] dark:bg-white/10">
                        {columnTasks.length}
                      </span>
                    </div>

                    {canManage && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => openCreate(status)}
                        aria-label={es ? "Agregar tarea" : "Add task"}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-blue-600 disabled:opacity-50 dark:hover:bg-white/10"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-3">
                    {columnTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        members={members}
                        es={es}
                        canManage={canManage}
                        pending={pending}
                        onEdit={() => openEdit(task)}
                        onStatusChange={(nextStatus) =>
                          changeStatus(task, nextStatus)
                        }
                      />
                    ))}

                    {columnTasks.length === 0 && (
                      <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-400 dark:border-white/10">
                        {es ? "No hay tareas" : "No tasks"}
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
        </div>
      ) : (
        /* LIST VIEW */

        <section className={panel}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-3 font-medium">
                    {es ? "Tarea" : "Task"}
                  </th>

                  <th className="px-3 py-3 font-medium">
                    {es ? "Estado" : "Status"}
                  </th>

                  <th className="px-3 py-3 font-medium">
                    {es ? "Prioridad" : "Priority"}
                  </th>

                  <th className="px-3 py-3 font-medium">
                    {es ? "Responsable" : "Assignee"}
                  </th>

                  {canManage && (
                    <th className="px-3 py-3 font-medium">
                      {es ? "Acciones" : "Actions"}
                    </th>
                  )}
                </tr>
              </thead>

              <tbody>
                {filteredTasks.map((task) => {
                  const assignee = members.find(
                    (member) => member.id === task.assigned_to,
                  );

                  return (
                    <tr
                      key={task.id}
                      className="border-b border-slate-100 last:border-0 dark:border-white/5"
                    >
                      <td className="max-w-xs px-3 py-4">
                        <p className="break-words font-medium">
                          {task.title}
                        </p>

                        {task.description && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                            {task.description}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-4">
                        <StatusBadge status={task.status} es={es} />
                      </td>

                      <td className="px-3 py-4">
                        <PriorityBadge priority={task.priority} es={es} />
                      </td>

                      <td className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400">
                        {assignee?.full_name ??
                          (task.assigned_to
                            ? es
                              ? "Miembro asignado"
                              : "Assigned member"
                            : es
                              ? "Sin asignar"
                              : "Unassigned")}
                      </td>

                      {canManage && (
                        <td className="px-3 py-4">
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => openEdit(task)}
                            className="inline-flex items-center gap-2 rounded-lg bg-blue-500/10 px-3 py-2 text-xs font-medium text-blue-600 disabled:opacity-50 dark:text-blue-300"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {es ? "Editar" : "Edit"}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredTasks.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">
                {es
                  ? "No se encontraron tareas."
                  : "No tasks found."}
              </p>
            )}
          </div>
        </section>
      )}

      {/* CREATE / EDIT MODAL */}

      {modalOpen && canManage && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-dialog-title"
            className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#151E2B]"
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2
                  id="task-dialog-title"
                  className="text-xl font-semibold"
                >
                  {editingTask
                    ? es
                      ? "Editar tarea"
                      : "Edit task"
                    : es
                      ? "Nueva tarea"
                      : "New task"}
                </h2>

                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {projectName}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={pending}
                aria-label={es ? "Cerrar" : "Close"}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveTask} className="space-y-4">
              <input type="hidden" name="lang" value={lang} />

              <input
                type="hidden"
                name="project_id"
                value={projectId}
              />

              {editingTask && (
                <input
                  type="hidden"
                  name="task_id"
                  value={editingTask.id}
                />
              )}

              <label className="block">
                <span className="mb-2 block text-sm font-medium">
                  {es ? "Título" : "Title"}
                </span>

                <input
                  name="title"
                  required
                  maxLength={150}
                  defaultValue={editingTask?.title ?? ""}
                  className={fieldClass}
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium">
                  {es ? "Descripción" : "Description"}
                </span>

                <textarea
                  name="description"
                  rows={4}
                  maxLength={2000}
                  defaultValue={editingTask?.description ?? ""}
                  className={`${fieldClass} resize-y`}
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium">
                    {es ? "Estado" : "Status"}
                  </span>

                  <select
                    name="status"
                    defaultValue={editingTask?.status ?? initialStatus}
                    className={fieldClass}
                  >
                    {statuses.map((status) => (
                      <option key={status} value={status}>
                        {es
                          ? statusConfig[status].es
                          : statusConfig[status].en}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-medium">
                    {es ? "Prioridad" : "Priority"}
                  </span>

                  <select
                    name="priority"
                    defaultValue={editingTask?.priority ?? "medium"}
                    className={fieldClass}
                  >
                    {priorities.map((priority) => (
                      <option key={priority} value={priority}>
                        {es
                          ? priorityConfig[priority].es
                          : priorityConfig[priority].en}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="mb-2 block text-sm font-medium">
                  {es ? "Responsable" : "Assignee"}
                </span>

                <select
                  name="assigned_to"
                  defaultValue={editingTask?.assigned_to ?? ""}
                  className={fieldClass}
                >
                  <option
                    value=""
                    disabled={Boolean(editingTask?.assigned_to)}
                  >
                    {es ? "Sin asignar" : "Unassigned"}
                  </option>

                  {editingTask?.assigned_to &&
                    !members.some(
                      (member) =>
                        member.id === editingTask.assigned_to,
                    ) && (
                      <option value={editingTask.assigned_to}>
                        {es
                          ? "Responsable anterior"
                          : "Previous assignee"}
                      </option>
                    )}

                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.full_name}
                    </option>
                  ))}
                </select>
              </label>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={pending}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium disabled:opacity-50 dark:border-white/10"
                >
                  {es ? "Cancelar" : "Cancel"}
                </button>

                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {pending && (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  )}

                  {pending
                    ? es
                      ? "Guardando..."
                      : "Saving..."
                    : es
                      ? "Guardar tarea"
                      : "Save task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}