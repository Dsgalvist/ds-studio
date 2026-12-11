import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import { createClient } from "@/backend/supabase/server";

import HoursView from "@/frontend/components/portal/project/HoursView";

import type { TimeSession } from "./actions";

export const instant = false;

async function HoursContent({ params }: Props) {
  await connection();

  const data = await loadProjectWorkspace({ params });

  if (!data.isAdmin || !data.canManage) {
    notFound();
  }

  const supabase = await createClient();

  const [timerResult, entriesResult] = await Promise.all([
    supabase.rpc("ds_get_active_timer"),

    supabase.rpc("ds_get_project_time_entries", {
      p_project_id: data.project.id,
    }),
  ]);

  const timer = timerResult.data?.[0] ?? null;

  const activeSession: TimeSession | null = timer
    ? {
        id: timer.entry_id,
        projectId: timer.project_id,
        taskId: timer.task_id,
        userId: data.user.id,
        status: timer.status,
        accumulatedSeconds: timer.duration_seconds,
        startedAt: timer.started_at,
        runningSince: timer.resumed_at ?? null,
        completedAt: null,
      }
    : null;

  const entries = entriesResult.data ?? [];

  const members = new Map<
    string,
    { id: string; name: string }
  >();

  for (const member of data.members) {
    if (member.role === "admin" && member.is_active) {
      members.set(member.user_id, {
        id: member.user_id,
        name: member.full_name,
      });
    }
  }

  // Preserve historical contributors even if their
  // project membership is no longer active.

  for (const entry of entries) {
    if (!members.has(entry.user_id)) {
      members.set(entry.user_id, {
        id: entry.user_id,
        name:
          entry.full_name ||
          (data.es ? "Integrante" : "Member"),
      });
    }
  }

  const hoursData = {
    es: data.es,

    projectId: data.project.id,
    projectName: data.project.name,

    userId: data.user.id,
    userName:
      data.profile?.full_name ||
      data.user.email ||
      "D/S Studio",

    tasks: data.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      assignedTo: task.assigned_to,
    })),

    members: Array.from(members.values()),

    entries: entries.map((entry) => ({
      id: entry.entry_id,
      userId: entry.user_id,
      taskId: entry.task_id,
      hours: entry.duration_seconds / 3600,
      workedOn: entry.worked_on,
      description: entry.description ?? null,
    })),

    activeSession,

    otherProjectSession:
      activeSession !== null &&
      activeSession.projectId !== data.project.id,

    loadError:
      timerResult.error ||
      entriesResult.error ||
      data.errors.tasks ||
      data.errors.members
        ? data.es
          ? "No se pudieron cargar todos los datos de horas."
          : "Unable to load all time tracking data."
        : null,
  };

  return <HoursView data={hoursData} />;
}

export default function HoursPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" />

            <p className="text-sm text-slate-500 dark:text-slate-400">
              Loading hours...
            </p>
          </div>
        </div>
      }
    >
      <HoursContent params={params} />
    </Suspense>
  );
}