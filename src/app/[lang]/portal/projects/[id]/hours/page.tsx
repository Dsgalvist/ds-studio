
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import HoursView from "@/frontend/components/portal/project/HoursView";

async function HoursContent({ params }: Props) {
  await connection();

  const data = await loadProjectWorkspace({ params });

  if (!data.isAdmin) {
    notFound();
  }

  const [sessionsResult, entriesResult] = await Promise.all([
    data.supabase
      .from("time_sessions")
      .select(
        "id, project_id, task_id, user_id, status, accumulated_seconds, started_at, running_since, completed_at",
      )
      .eq("user_id", data.user.id)
      .in("status", ["running", "paused"])
      .order("created_at", { ascending: false }),

    data.supabase
      .from("time_entries")
      .select(
        "id, user_id, task_id, hours, worked_on, description",
      )
      .eq("project_id", data.project.id)
      .order("worked_on", { ascending: false }),
  ]);

  const openSessions = sessionsResult.data ?? [];

  const hoursData = {
    es: data.es,
    projectId: String(data.project.id),
    projectName: String(data.project.name),
    userId: String(data.user.id),
    userName: String(data.profile.full_name ?? "Usuario"),

    tasks: data.tasks.map((task) => ({
      id: String(task.id),
      title: String(task.title),
      status: String(task.status),
      assignedTo: task.assigned_to
        ? String(task.assigned_to)
        : null,
    })),

    members: data.memberProfiles.map((member) => ({
      id: String(member.id),
      name: String(member.full_name ?? "Usuario"),
    })),

    entries: (entriesResult.data ?? []).map((entry) => ({
      id: String(entry.id),
      userId: String(entry.user_id),
      taskId: entry.task_id ? String(entry.task_id) : null,
      hours: Number(entry.hours) || 0,
      workedOn: String(entry.worked_on),
      description: entry.description
        ? String(entry.description)
        : null,
    })),

    activeSession: openSessions.length
      ? {
          id: String(openSessions[0].id),
          projectId: String(openSessions[0].project_id),
          taskId: String(openSessions[0].task_id),
          userId: String(openSessions[0].user_id),
          status: String(openSessions[0].status) as
            | "running"
            | "paused"
            | "completed",
          accumulatedSeconds:
            Number(openSessions[0].accumulated_seconds) || 0,
          startedAt: String(openSessions[0].started_at),
          runningSince: openSessions[0].running_since
            ? String(openSessions[0].running_since)
            : null,
          completedAt: openSessions[0].completed_at
            ? String(openSessions[0].completed_at)
            : null,
        }
      : null,

    otherProjectSession: openSessions.find(
      (session) => session.project_id !== data.project.id,
    )
      ? true
      : false,

    loadError:
      sessionsResult.error?.message ??
      entriesResult.error?.message ??
      null,
  };

  return <HoursView data={hoursData} />;
}

export default function HoursPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500 dark:text-slate-400">
          Loading hours...
        </div>
      }
    >
      <HoursContent params={params} />
    </Suspense>
  );
}
