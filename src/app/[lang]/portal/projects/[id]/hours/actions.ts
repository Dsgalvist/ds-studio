"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";

type SessionStatus = "running" | "paused" | "completed";

export type TimeSession = {
  id: string;
  projectId: string;
  taskId: string;
  userId: string;
  status: SessionStatus;
  accumulatedSeconds: number;
  startedAt: string;
  runningSince: string | null;
  completedAt: string | null;
};

type ActionResult =
  | { ok: true; session: TimeSession }
  | { ok: false; error: string };

type ManualEntryResult =
  | { ok: true; entryId: string }
  | { ok: false; error: string };

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function normalizeSession(row: Record<string, unknown>): TimeSession {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    taskId: String(row.task_id),
    userId: String(row.user_id),
    status: String(row.status) as SessionStatus,
    accumulatedSeconds: Number(row.accumulated_seconds) || 0,
    startedAt: String(row.started_at),
    runningSince: row.running_since ? String(row.running_since) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
  };
}

function validDate(value: string): boolean {
  if (!datePattern.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

async function authenticatedClient() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("Authentication required.");
  }

  return { supabase, user };
}

async function verifyProjectMembership(
  supabase: Awaited<ReturnType<typeof createClient>>,
  projectId: string,
  userId: string,
) {
  const { data, error } = await supabase
    .from("project_members")
    .select("user_id")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    throw new Error("Project access denied.");
  }
}

function refreshHours(projectId: string) {
  // Refresh both supported locales because the server action
  // does not receive the current locale.
  for (const lang of ["es", "en"]) {
    const base = `/${lang}/portal/projects/${projectId}`;

    revalidatePath(`${base}/hours`);
    revalidatePath(`${base}/tasks`);
    revalidatePath(base);
    revalidatePath(`/${lang}/portal/dashboard`);
  }
}

async function execute(
  operation: "start" | "pause" | "resume" | "save",
  projectId: string,
  taskId?: string,
  sessionId?: string,
): Promise<ActionResult> {
  try {
    if (!uuid.test(projectId)) {
      return {
        ok: false,
        error: "Invalid project.",
      };
    }

    if (operation === "start" && (!taskId || !uuid.test(taskId))) {
      return {
        ok: false,
        error: "Select a valid task first.",
      };
    }

    if (operation !== "start" && (!sessionId || !uuid.test(sessionId))) {
      return {
        ok: false,
        error: "Invalid session.",
      };
    }

    const { supabase, user } = await authenticatedClient();

    await verifyProjectMembership(supabase, projectId, user.id);

    const rpcName =
      operation === "start"
        ? "ds_start_time_session"
        : operation === "pause"
          ? "ds_pause_time_session"
          : operation === "resume"
            ? "ds_resume_time_session"
            : "ds_save_time_session";

    const args =
      operation === "start"
        ? {
            p_project_id: projectId,
            p_task_id: taskId!,
          }
        : {
            p_session_id: sessionId!,
          };

    const { data, error } = await supabase.rpc(rpcName, args);

    if (error) {
      return {
        ok: false,
        error: error.message,
      };
    }

    if (!data) {
      return {
        ok: false,
        error: "The server did not return a session.",
      };
    }

    const session = normalizeSession(data as Record<string, unknown>);

    if (session.userId !== user.id || session.projectId !== projectId) {
      return {
        ok: false,
        error: "Session ownership verification failed.",
      };
    }

    // Only saved sessions change the recorded hours.
    if (operation === "save" && session.status === "completed") {
      refreshHours(projectId);
    }

    return {
      ok: true,
      session,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unexpected server error.",
    };
  }
}

export async function startTimeSession(
  projectId: string,
  taskId: string,
): Promise<ActionResult> {
  return execute("start", projectId, taskId);
}

export async function pauseTimeSession(
  projectId: string,
  sessionId: string,
): Promise<ActionResult> {
  return execute("pause", projectId, undefined, sessionId);
}

export async function resumeTimeSession(
  projectId: string,
  sessionId: string,
): Promise<ActionResult> {
  return execute("resume", projectId, undefined, sessionId);
}

export async function saveTimeSession(
  projectId: string,
  sessionId: string,
): Promise<ActionResult> {
  return execute("save", projectId, undefined, sessionId);
}

/**
 * Adds a manual time entry for the authenticated user.
 *
 * Authorization and task assignment are verified again
 * inside the Supabase RPC.
 *
 * This action never changes task status or revenue splits.
 */
export async function addManualTimeEntry(
  projectId: string,
  taskId: string,
  workedOn: string,
  hours: number,
  description: string,
): Promise<ManualEntryResult> {
  try {
    if (!uuid.test(projectId) || !uuid.test(taskId)) {
      return {
        ok: false,
        error: "Invalid project or task.",
      };
    }

    if (!validDate(workedOn)) {
      return {
        ok: false,
        error: "Invalid work date.",
      };
    }

    if (
      !Number.isFinite(hours) ||
      hours < 0.01 ||
      hours > 24 ||
      Math.abs(hours * 100 - Math.round(hours * 100)) > 0.000001
    ) {
      return {
        ok: false,
        error:
          "Hours must be between 0.01 and 24, with at most two decimal places.",
      };
    }

    const cleanDescription = description.trim();

    if (cleanDescription.length > 500) {
      return {
        ok: false,
        error: "Description cannot exceed 500 characters.",
      };
    }

    const { supabase, user } = await authenticatedClient();

    await verifyProjectMembership(supabase, projectId, user.id);

    const { data, error } = await supabase.rpc("ds_add_manual_time_entry", {
      p_project_id: projectId,
      p_task_id: taskId,
      p_worked_on: workedOn,
      p_hours: hours,
      p_description: cleanDescription || null,
    });

    if (error) {
      console.error("[hours:manual:create]", error.message);

      return {
        ok: false,
        error: error.message,
      };
    }

    if (!data || typeof data.id !== "string") {
      return {
        ok: false,
        error: "The server did not return the saved entry.",
      };
    }

    refreshHours(projectId);

    return {
      ok: true,
      entryId: data.id,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Unable to save manual hours.",
    };
  }
}
