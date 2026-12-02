
import { Suspense } from "react";
import { connection } from "next/server";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import TasksView from "@/frontend/components/portal/project/TasksView";

async function TasksContent({ params }: Props) {
  await connection();

  const data = await loadProjectWorkspace({ params });

  const viewData = {
    lang: data.lang,
    es: data.es,
    projectId: String(data.project.id),
    projectName: String(data.project.name),
    canManage: Boolean(data.canManage),
    tasks: data.tasks.map((task) => ({
      id: String(task.id),
      title: String(task.title),
      description: task.description
        ? String(task.description)
        : null,
      status: String(task.status),
      assigned_to: task.assigned_to
        ? String(task.assigned_to)
        : null,
      due_on: task.due_on ? String(task.due_on) : null,
      completed_at: task.completed_at
        ? String(task.completed_at)
        : null,
      completed_by: task.completed_by
        ? String(task.completed_by)
        : null,
    })),
    members: data.taskMembers.map((member) => ({
      id: String(member.id),
      full_name: String(member.full_name ?? "Usuario"),
    })),
    loadError: data.tasksResult.error?.message ?? null,
  };

  return <TasksView data={viewData} />;
}

export default function TasksPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Loading tasks...
            </p>
          </div>
        </div>
      }
    >
      <TasksContent params={params} />
    </Suspense>
  );
}
