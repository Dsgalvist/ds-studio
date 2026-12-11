"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/backend/supabase/server";
import type { Database } from "@/shared/types/database.types";

type SessionStatus = Database["public"]["Enums"]["time_entry_status"];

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

type Supabase = Awaited<ReturnType<typeof createClient>>;

type ActiveTimer =
  Database["public"]["Functions"]["ds_get_active_timer"]["Returns"][number];

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T12:00:00Z`);

  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function normalizeTimer(timer: ActiveTimer, userId: string): TimeSession {
  return {
    id: timer.entry_id,
    projectId: timer.project_id,
    taskId: timer.task_id,
    userId,
    status: timer.status,
    accumulatedSeconds: timer.duration_seconds,
    startedAt: timer.started_at,
    runningSince: timer.resumed_at ?? null,
    completedAt: null,
  };
}

async function authenticatedManager(projectId: string) {
  if (!uuid.test(projectId)) {
    throw new Error("Invalid project.");
  }

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("Authentication required.");
  }

  const [verification, role, access] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),

    supabase.rpc("ds_current_role"),

    supabase.rpc("ds_is_project_admin", {
      p_project_id: projectId,
    }),
  ]);

  if (
    verification.error ||
    verification.data !== true ||
    role.error ||
    role.data !== "admin" ||
    access.error ||
    access.data !== true
  ) {
    throw new Error("Project administrator access required.");
  }

  return { supabase, user };
}

async function verifyTask(
  supabase: Supabase,
  projectId: string,
  taskId: string,
  userId: string,
) {
  if (!uuid.test(taskId)) {
    throw new Error("Invalid task.");
  }

  const { data, error } = await supabase
    .from("tasks")
    .select("id, assigned_to, status")
    .eq("id", taskId)
    .eq("project_id", projectId)
    .single();

  if (error || !data) {
    throw new Error("Task not found.");
  }

  if (data.assigned_to !== userId) {
    throw new Error("You can only log time on your own tasks.");
  }

  if (data.status !== "todo" && data.status !== "in_progress") {
    throw new Error("This task is not available for time tracking.");
  }

  return data;
}

async function getActiveTimer(supabase: Supabase) {
  const { data, error } = await supabase.rpc("ds_get_active_timer");

  if (error) {
    console.error("[hours:active]", error.message);

    throw new Error("Unable to load the active timer.");
  }

  return data?.[0] ?? null;
}

function refreshHours(projectId: string) {
  for (const lang of ["es", "en"]) {
    const base = `/${lang}/portal/projects/${projectId}`;

    revalidatePath(base, "layout");
    revalidatePath(`${base}/hours`);
    revalidatePath(`${base}/tasks`);

    revalidatePath(`/${lang}/portal/dashboard`);
    revalidatePath(`/${lang}/portal/admin/dashboard`);
    revalidatePath(`/${lang}/portal/client/dashboard`);
  }
}

function failure(
  error: unknown,
  fallback: string,
): { ok: false; error: string } {
  return {
    ok: false,
    error: error instanceof Error ? error.message : fallback,
  };
}

// ============================================================
// START TIMER
// ============================================================

export async function startTimeSession(
  projectId: string,
  taskId: string,
): Promise<ActionResult> {
  try {
    const { supabase, user } = await authenticatedManager(projectId);

    await verifyTask(supabase, projectId, taskId, user.id);

    const activeTimer = await getActiveTimer(supabase);

    if (activeTimer) {
      throw new Error("You already have an open timer.");
    }

    const { data: entryId, error } = await supabase.rpc("ds_start_timer", {
      p_task_id: taskId,
    });

    if (error || !entryId) {
      console.error("[hours:start]", error?.message);

      throw new Error("Unable to start the timer.");
    }

    refreshHours(projectId);

    const timer = await getActiveTimer(supabase);

    if (
      !timer ||
      timer.entry_id !== entryId ||
      timer.project_id !== projectId ||
      timer.task_id !== taskId
    ) {
      throw new Error(
        "Timer started, but its current state could not be loaded. Refresh the page.",
      );
    }

    return {
      ok: true,
      session: normalizeTimer(timer, user.id),
    };
  } catch (error) {
    return failure(error, "Unable to start the timer.");
  }
}

// ============================================================
// PAUSE / RESUME / STOP
// ============================================================

async function execute(
  operation: "pause" | "resume" | "save",
  projectId: string,
  sessionId: string,
): Promise<ActionResult> {
  try {
    if (!uuid.test(sessionId)) {
      throw new Error("Invalid timer.");
    }

    const { supabase, user } = await authenticatedManager(projectId);

    const currentTimer = await getActiveTimer(supabase);

    if (
      !currentTimer ||
      currentTimer.entry_id !== sessionId ||
      currentTimer.project_id !== projectId
    ) {
      throw new Error("No matching active timer was found in this project.");
    }

    if (operation === "pause" && currentTimer.status !== "running") {
      throw new Error("The timer is not running.");
    }

    if (operation === "resume" && currentTimer.status !== "paused") {
      throw new Error("The timer is not paused.");
    }

    const result =
      operation === "pause"
        ? await supabase.rpc("ds_pause_timer", {
            p_entry_id: sessionId,
          })
        : operation === "resume"
          ? await supabase.rpc("ds_resume_timer", {
              p_entry_id: sessionId,
            })
          : await supabase.rpc("ds_stop_timer", {
              p_entry_id: sessionId,
            });

    if (result.error) {
      console.error(`[hours:${operation}]`, result.error.message);

      throw new Error("Unable to update the timer.");
    }

    refreshHours(projectId);

    if (operation === "save") {
      const { data: entries, error } = await supabase.rpc(
        "ds_get_my_time_entries",
        {
          p_project_id: projectId,
        },
      );

      const savedEntry = entries?.find((entry) => entry.entry_id === sessionId);

      if (error || !savedEntry) {
        throw new Error(
          "Timer stopped, but the saved entry could not be loaded. Refresh the page.",
        );
      }

      return {
        ok: true,
        session: {
          id: savedEntry.entry_id,
          projectId,
          taskId: savedEntry.task_id,
          userId: user.id,
          status: "completed",
          accumulatedSeconds: savedEntry.duration_seconds,
          startedAt: savedEntry.started_at ?? currentTimer.started_at,
          runningSince: null,
          completedAt: savedEntry.ended_at ?? null,
        },
      };
    }

    const updatedTimer = await getActiveTimer(supabase);

    if (
      !updatedTimer ||
      updatedTimer.entry_id !== sessionId ||
      updatedTimer.project_id !== projectId
    ) {
      throw new Error(
        "Timer updated, but its current state could not be loaded. Refresh the page.",
      );
    }

    return {
      ok: true,
      session: normalizeTimer(updatedTimer, user.id),
    };
  } catch (error) {
    return failure(error, "Unable to update the timer.");
  }
}

export async function pauseTimeSession(
  projectId: string,
  sessionId: string,
): Promise<ActionResult> {
  return execute("pause", projectId, sessionId);
}

export async function resumeTimeSession(
  projectId: string,
  sessionId: string,
): Promise<ActionResult> {
  return execute("resume", projectId, sessionId);
}

export async function saveTimeSession(
  projectId: string,
  sessionId: string,
): Promise<ActionResult> {
  return execute("save", projectId, sessionId);
}

// ============================================================
// MANUAL TIME ENTRY
// ============================================================

export async function addManualTimeEntry(
  projectId: string,
  taskId: string,
  workedOn: string,
  hours: number,
  description: string,
): Promise<ManualEntryResult> {
  try {
    if (!uuid.test(projectId) || !uuid.test(taskId)) {
      throw new Error("Invalid project or task.");
    }

    if (!validDate(workedOn)) {
      throw new Error("Invalid work date.");
    }

    if (workedOn > new Date().toISOString().slice(0, 10)) {
      throw new Error("Future dates are not allowed.");
    }

    if (
      !Number.isFinite(hours) ||
      hours < 0.01 ||
      hours > 24 ||
      Math.abs(hours * 100 - Math.round(hours * 100)) > 0.000001
    ) {
      throw new Error(
        "Hours must be between 0.01 and 24, with at most two decimal places.",
      );
    }

    const cleanDescription = description.trim();

    if (cleanDescription.length > 500) {
      throw new Error("Description cannot exceed 500 characters.");
    }

    const durationSeconds = Math.round(hours * 3600);

    const { supabase, user } = await authenticatedManager(projectId);

    await verifyTask(supabase, projectId, taskId, user.id);

    const { data: entryId, error } = await supabase.rpc(
      "ds_create_manual_time_entry",
      {
        p_task_id: taskId,
        p_duration_seconds: durationSeconds,
        p_worked_on: workedOn,

        ...(cleanDescription ? { p_description: cleanDescription } : {}),
      },
    );

    if (error || !entryId) {
      console.error("[hours:manual]", error?.message);

      throw new Error("Unable to save manual hours.");
    }

    refreshHours(projectId);

    return {
      ok: true,
      entryId,
    };
  } catch (error) {
    return failure(error, "Unable to save manual hours.");
  }
}

export async function updateTimeEntry(
  projectId: string,
  entryId: string,
  durationSeconds: number,
  workedOn: string,
  description: string,
): Promise<ManualEntryResult> {
  try {
    if (
      !uuid.test(entryId) ||
      !Number.isSafeInteger(durationSeconds) ||
      durationSeconds <= 0 ||
      !validDate(workedOn) ||
      workedOn > new Date().toISOString().slice(0, 10) ||
      typeof description !== "string" ||
      description.trim().length > 500
    ) {
      throw new Error("Invalid time entry details.");
    }
    const { supabase } = await authenticatedManager(projectId);
    const { data: entries, error: readError } = await supabase.rpc(
      "ds_get_my_time_entries",
      { p_project_id: projectId },
    );
    const entry = entries?.find((item) => item.entry_id === entryId);
    if (readError || !entry) throw new Error("Time entry not found.");
    const { data: updatedId, error } = await supabase.rpc(
      "ds_update_time_entry",
      {
        p_entry_id: entryId,
        p_duration_seconds: durationSeconds,
        p_worked_on: workedOn,
        p_description: description.trim(),
      },
    );
    if (error || !updatedId) {
      console.error("[hours:edit]", error?.message);
      throw new Error("Unable to update time entry.");
    }
    refreshHours(projectId);
    return { ok: true, entryId: updatedId };
  } catch (error) {
    return failure(error, "Unable to update time entry.");
  }
}
