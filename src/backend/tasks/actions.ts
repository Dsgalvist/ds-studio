"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

type TaskStatus = "todo" | "in_progress" | "blocked" | "done";

const statuses: TaskStatus[] = ["todo", "in_progress", "blocked", "done"];

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const allowedText = /^[\p{L}\p{N}\p{M}\s.,:;()¿?¡!\-_/+#&%]+$/u;

function get(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function context(form: FormData) {
  const lang = get(form, "lang");
  const projectId = get(form, "project_id");

  if (!isLocale(lang) || !uuid.test(projectId)) {
    throw new Error("Invalid request context");
  }

  return { lang, projectId };
}

function dateValid(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const [y, m, d] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));

  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

function taskFields(form: FormData) {
  const title = get(form, "title");
  const description = get(form, "description");
  const assignedTo = get(form, "assigned_to");
  const dueOn = get(form, "due_on");

  if (!title || title.length > 150 || !allowedText.test(title)) {
    throw new Error(
      "Title must be 1–150 characters and contain only permitted characters",
    );
  }

  if (description.length > 2000) {
    throw new Error("Description exceeds 2000 characters");
  }

  if (dueOn && !dateValid(dueOn)) {
    throw new Error("Invalid due date");
  }

  if (assignedTo && !uuid.test(assignedTo)) {
    throw new Error("Invalid assignee");
  }

  return {
    title,
    description: description || null,
    assigned_to: assignedTo || null,
    due_on: dueOn || null,
  };
}

async function manager(projectId: string) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || profile?.role !== "admin") {
    throw new Error("Administrator access required");
  }

  const { data: member, error } = await supabase
    .from("project_members")
    .select("can_manage")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !member?.can_manage) {
    throw new Error("You cannot manage this project");
  }

  return supabase;
}

async function verifyAssignee(
  supabase: Awaited<ReturnType<typeof createClient>>,
  projectId: string,
  assignee: string | null,
) {
  if (!assignee) return;

  const { data, error } = await supabase
    .from("project_members")
    .select("user_id")
    .eq("project_id", projectId)
    .eq("user_id", assignee)
    .maybeSingle();

  if (error || !data) {
    throw new Error("Assignee must belong to this project");
  }
}

function refresh(lang: string, projectId: string) {
  const base = `/${lang}/portal/projects/${projectId}`;

  revalidatePath(base);
  revalidatePath(`${base}/tasks`);
  revalidatePath(`${base}/hours`);
  revalidatePath(`/${lang}/portal/dashboard`);
}

export async function createTask(form: FormData) {
  const { lang, projectId } = context(form);
  const supabase = await manager(projectId);
  const fields = taskFields(form);

  await verifyAssignee(supabase, projectId, fields.assigned_to);

  const { data, error } = await supabase
    .from("tasks")
    .insert({
      project_id: projectId,
      ...fields,
      status: "todo",
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("[tasks:create]", error?.message);
    throw new Error(error?.message ?? "Unable to create task");
  }

  refresh(lang, projectId);

  return {
    success: true,
    taskId: data.id,
  };
}

export async function updateTask(form: FormData) {
  const { lang, projectId } = context(form);
  const supabase = await manager(projectId);

  const taskId = get(form, "task_id");
  const status = get(form, "status") as TaskStatus;

  if (!uuid.test(taskId) || !statuses.includes(status)) {
    throw new Error("Invalid task or status");
  }

  const fields = taskFields(form);

  await verifyAssignee(supabase, projectId, fields.assigned_to);

  const { data, error } = await supabase
    .from("tasks")
    .update({
      ...fields,
      status,
    })
    .eq("id", taskId)
    .eq("project_id", projectId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[tasks:update]", error?.message);
    throw new Error(error?.message ?? "Unable to update task");
  }

  refresh(lang, projectId);

  return { success: true };
}

export async function updateTaskStatus(form: FormData) {
  const { lang, projectId } = context(form);
  const supabase = await manager(projectId);

  const taskId = get(form, "task_id");
  const status = get(form, "status") as TaskStatus;

  if (!uuid.test(taskId) || !statuses.includes(status)) {
    throw new Error("Invalid task or status");
  }

  const { data, error } = await supabase
    .from("tasks")
    .update({ status })
    .eq("id", taskId)
    .eq("project_id", projectId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[tasks:status]", error?.message);
    throw new Error(error?.message ?? "Unable to change task status");
  }

  refresh(lang, projectId);

  return { success: true };
}

export async function deleteTask(form: FormData) {
  const { lang, projectId } = context(form);
  const supabase = await manager(projectId);

  const taskId = get(form, "task_id");

  if (!uuid.test(taskId)) {
    throw new Error("Invalid task");
  }

  // Preserve recorded work history.
  const [entriesResult, sessionsResult] = await Promise.all([
    supabase
      .from("time_entries")
      .select("id")
      .eq("project_id", projectId)
      .eq("task_id", taskId)
      .limit(1),

    supabase
      .from("time_sessions")
      .select("id")
      .eq("project_id", projectId)
      .eq("task_id", taskId)
      .limit(1),
  ]);

  if (entriesResult.error || sessionsResult.error) {
    throw new Error("Unable to verify the task's time history");
  }

  if (
    (entriesResult.data?.length ?? 0) > 0 ||
    (sessionsResult.data?.length ?? 0) > 0
  ) {
    throw new Error(
      "This task has recorded work time and cannot be deleted. Keep it as completed or blocked to preserve the history.",
    );
  }

  const { data, error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("project_id", projectId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[tasks:delete]", error?.message);
    throw new Error(error?.message ?? "Unable to delete task");
  }

  refresh(lang, projectId);

  return { success: true };
}
