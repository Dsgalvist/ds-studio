"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";
import type { Database } from "@/shared/types/database.types";

type TaskStatus = Database["public"]["Enums"]["task_status"];
type TaskPriority = Database["public"]["Enums"]["task_priority"];

const statuses: readonly TaskStatus[] = [
  "todo",
  "in_progress",
  "blocked",
  "done",
];

const priorities: readonly TaskPriority[] = ["low", "medium", "high", "urgent"];

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function get(form: FormData, key: string): string {
  const value = form.get(key);

  return typeof value === "string" ? value.trim() : "";
}

function isStatus(value: string): value is TaskStatus {
  return statuses.some((status) => status === value);
}

function isPriority(value: string): value is TaskPriority {
  return priorities.some((priority) => priority === value);
}

function context(form: FormData) {
  const lang = get(form, "lang");
  const projectId = get(form, "project_id");

  if (!isLocale(lang) || !uuid.test(projectId)) {
    throw new Error("Invalid request context");
  }

  return { lang, projectId };
}

function taskFields(form: FormData) {
  const title = get(form, "title");
  const description = get(form, "description");
  const assignedTo = get(form, "assigned_to");
  const priority = get(form, "priority") || "medium";
  const status = get(form, "status") || "todo";

  if (!title || title.length > 150) {
    throw new Error("Invalid task title");
  }

  if (description.length > 2000) {
    throw new Error("Description exceeds 2000 characters");
  }

  if (assignedTo && !uuid.test(assignedTo)) {
    throw new Error("Invalid assignee");
  }

  if (!isPriority(priority)) {
    throw new Error("Invalid task priority");
  }

  if (!isStatus(status)) {
    throw new Error("Invalid task status");
  }

  return {
    title,
    description,
    assignedTo,
    priority,
    status,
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
    throw new Error("Administrator access required");
  }

  return supabase;
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function verifyTask(
  supabase: Supabase,
  projectId: string,
  taskId: string,
) {
  if (!uuid.test(taskId)) {
    throw new Error("Invalid task");
  }

  const { data, error } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("project_id", projectId)
    .single();

  if (error || !data) {
    throw new Error("Task not found");
  }

  return data;
}

async function verifyAssignee(
  supabase: Supabase,
  projectId: string,
  assignee: string,
) {
  if (!assignee) return;

  const { data, error } = await supabase.rpc("ds_get_project_members", {
    p_project_id: projectId,
  });

  if (
    error ||
    !data?.some(
      (member) =>
        member.user_id === assignee &&
        member.is_active &&
        member.role === "admin",
    )
  ) {
    throw new Error("Assignee must be an active project administrator");
  }
}

function refresh(projectId: string) {
  for (const lang of ["en", "es"]) {
    const base = `/${lang}/portal/projects/${projectId}`;

    revalidatePath(base, "layout");
    revalidatePath(`${base}/tasks`);
    revalidatePath(`${base}/hours`);
    revalidatePath(`/${lang}/portal/dashboard`);
    revalidatePath(`/${lang}/portal/admin/dashboard`);
    revalidatePath(`/${lang}/portal/client/dashboard`);
  }
}

// ============================================================
// CREATE TASK
// ============================================================

export async function createTask(form: FormData) {
  const { projectId } = context(form);
  const supabase = await manager(projectId);
  const fields = taskFields(form);

  await verifyAssignee(supabase, projectId, fields.assignedTo);

  const { data, error } = await supabase.rpc("ds_create_task", {
    p_project_id: projectId,
    p_title: fields.title,
    p_priority: fields.priority,
    p_status: fields.status,

    ...(fields.description ? { p_description: fields.description } : {}),

    ...(fields.assignedTo ? { p_assigned_to: fields.assignedTo } : {}),
  });

  if (error || !data) {
    console.error("[tasks:create]", error?.message);

    throw new Error("Unable to create task");
  }

  refresh(projectId);

  return {
    success: true,
    taskId: data,
  };
}

// ============================================================
// UPDATE TASK
// ============================================================

export async function updateTask(form: FormData) {
  const { projectId } = context(form);
  const supabase = await manager(projectId);

  const taskId = get(form, "task_id");
  const fields = taskFields(form);

  const currentTask = await verifyTask(supabase, projectId, taskId);

  const currentAssignee = currentTask.assigned_to ?? "";

  if (currentAssignee !== fields.assignedTo) {
    if (!fields.assignedTo) {
      throw new Error(
        "Removing an existing assignee is not supported by this interface",
      );
    }

    await verifyAssignee(supabase, projectId, fields.assignedTo);
  }

  try {
    if (
      currentTask.title !== fields.title ||
      (currentTask.description ?? "") !== fields.description
    ) {
      const { error } = await supabase.rpc("ds_update_task", {
        p_task_id: taskId,
        p_title: fields.title,
        p_description: fields.description,
      });

      if (error) {
        console.error("[tasks:update]", error.message);

        throw new Error("Unable to update task details");
      }
    }

    if (currentAssignee !== fields.assignedTo) {
      const { error } = await supabase.rpc("ds_assign_task", {
        p_task_id: taskId,
        p_assigned_to: fields.assignedTo,
      });

      if (error) {
        console.error("[tasks:assign]", error.message);

        throw new Error("Unable to update task assignee");
      }
    }

    if (currentTask.priority !== fields.priority) {
      const { error } = await supabase.rpc("ds_update_task_priority", {
        p_task_id: taskId,
        p_priority: fields.priority,
      });

      if (error) {
        console.error("[tasks:priority]", error.message);

        throw new Error("Unable to update task priority");
      }
    }

    if (currentTask.status !== fields.status) {
      const { error } = await supabase.rpc("ds_update_task_status", {
        p_task_id: taskId,
        p_status: fields.status,
      });

      if (error) {
        console.error("[tasks:status]", error.message);

        throw new Error("Unable to update task status");
      }
    }

    return { success: true };
  } finally {
    refresh(projectId);
  }
}

// ============================================================
// UPDATE TASK STATUS
// ============================================================

export async function updateTaskStatus(form: FormData) {
  const { projectId } = context(form);
  const supabase = await manager(projectId);

  const taskId = get(form, "task_id");
  const status = get(form, "status");

  if (!isStatus(status)) {
    throw new Error("Invalid task status");
  }

  await verifyTask(supabase, projectId, taskId);

  const { error } = await supabase.rpc("ds_update_task_status", {
    p_task_id: taskId,
    p_status: status,
  });

  if (error) {
    console.error("[tasks:status]", error.message);

    throw new Error("Unable to change task status");
  }

  refresh(projectId);

  return { success: true };
}

// ============================================================
// UPDATE TASK PRIORITY
// ============================================================

export async function updateTaskPriority(form: FormData) {
  const { projectId } = context(form);
  const supabase = await manager(projectId);

  const taskId = get(form, "task_id");
  const priority = get(form, "priority");

  if (!isPriority(priority)) {
    throw new Error("Invalid task priority");
  }

  await verifyTask(supabase, projectId, taskId);

  const { error } = await supabase.rpc("ds_update_task_priority", {
    p_task_id: taskId,
    p_priority: priority,
  });

  if (error) {
    console.error("[tasks:priority]", error.message);

    throw new Error("Unable to change task priority");
  }

  refresh(projectId);

  return { success: true };
}

// ============================================================
// LEGACY COMPATIBILITY
// ============================================================

export async function deleteTask(form: FormData) {
  const { projectId } = context(form);

  await manager(projectId);

  throw new Error("Task deletion is disabled to preserve project history");
}
