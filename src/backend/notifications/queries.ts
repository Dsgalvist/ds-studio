import "server-only";

import { createClient } from "@/backend/supabase/server";

import type { NotificationPage, NotificationQuery } from "./types";

const PAGE_SIZE = 25;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getNotificationClient(projectId?: string) {
  if (
    projectId !== undefined &&
    (typeof projectId !== "string" || !UUID_RE.test(projectId))
  ) {
    throw new Error("Invalid project ID.");
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required.");
  }

  const [verified, role] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),
    supabase.rpc("ds_current_role"),
  ]);

  if (
    verified.error ||
    verified.data !== true ||
    role.error ||
    (role.data !== "admin" && role.data !== "client")
  ) {
    throw new Error("Access denied.");
  }

  if (projectId) {
    const membership = await supabase.rpc("ds_is_project_member", {
      p_project_id: projectId,
    });

    if (membership.error || membership.data !== true) {
      throw new Error("Access denied.");
    }
  }

  return supabase;
}

export async function getNotifications(
  query: NotificationQuery = {},
): Promise<NotificationPage> {
  const { projectId, filter = "all", cursor } = query;

  if (filter !== "all" && filter !== "unread" && filter !== "read") {
    throw new Error("Invalid notification filter.");
  }

  if (
    cursor &&
    (typeof cursor.id !== "string" ||
      !UUID_RE.test(cursor.id) ||
      typeof cursor.createdAt !== "string" ||
      !Number.isFinite(Date.parse(cursor.createdAt)))
  ) {
    throw new Error("Invalid notification cursor.");
  }

  const supabase = await getNotificationClient(projectId);

  const args = {
    p_limit: PAGE_SIZE + 1,
    p_unread_only: filter === "unread",

    ...(cursor
      ? {
          p_before_created_at: cursor.createdAt,
          p_before_id: cursor.id,
        }
      : {}),
  };

  const [notificationsResult, countResult] = await Promise.all([
    filter === "read"
      ? supabase.rpc("ds_get_read_notifications", {
          p_limit: PAGE_SIZE + 1,
          ...(projectId ? { p_project_id: projectId } : {}),
          ...(cursor
            ? { p_before_created_at: cursor.createdAt, p_before_id: cursor.id }
            : {}),
        })
      : projectId
        ? supabase.rpc("ds_get_project_notifications", {
            ...args,
            p_project_id: projectId,
          })
        : supabase.rpc("ds_get_my_notifications", args),

    supabase.rpc(
      "ds_get_unread_notification_count",
      projectId
        ? {
            p_project_id: projectId,
          }
        : {},
    ),
  ]);

  if (
    notificationsResult.error ||
    countResult.error ||
    notificationsResult.data === null ||
    countResult.data === null
  ) {
    throw new Error("Unable to load notifications.");
  }

  const rows = notificationsResult.data;

  const hasMore = rows.length > PAGE_SIZE;

  const items = rows.slice(0, PAGE_SIZE);

  const last = items[items.length - 1];

  return {
    items,

    unreadCount: countResult.data,

    nextCursor:
      hasMore && last
        ? {
            createdAt: last.created_at,
            id: last.notification_id,
          }
        : null,
  };
}

export async function getUnreadNotificationCount(
  projectId?: string,
): Promise<number> {
  const supabase = await getNotificationClient(projectId);

  const { data, error } = await supabase.rpc(
    "ds_get_unread_notification_count",
    projectId
      ? {
          p_project_id: projectId,
        }
      : {},
  );

  if (error || data === null) {
    throw new Error("Unable to load unread notification count.");
  }

  return data;
}
