import { Suspense } from "react";
import { connection } from "next/server";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import TasksView from "@/frontend/components/portal/project/TasksView";

export const instant = false;

async function TasksContent({ params }: Props) {
  await connection();

  const data = await loadProjectWorkspace({ params });

  return (
    <TasksView
      data={{
        lang: data.lang,
        es: data.es,
        projectId: data.project.id,
        projectName: data.project.name,
        canManage: data.canManage,
        tasks: data.tasks.map((task) => ({
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          assigned_to: task.assigned_to,
          created_at: task.created_at,
          updated_at: task.updated_at,
        })),
        members: data.members
          .filter(
            (member) =>
              member.is_active &&
              member.role === "admin",
          )
          .map((member) => ({
            id: member.user_id,
            full_name: member.full_name,
          })),
        loadError: data.errors.tasks
          ? data.es
            ? "No se pudieron cargar las tareas."
            : "Unable to load tasks."
          : null,
      }}
    />
  );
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