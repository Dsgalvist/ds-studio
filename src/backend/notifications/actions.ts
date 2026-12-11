"use server";

import {
  getNotificationClient,
  getNotifications,
  getUnreadNotificationCount,
} from "./queries";

import type {
  NotificationLanguage,
  NotificationMutation,
  NotificationPage,
  NotificationQuery,
  NotificationResult,
} from "./types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadNotifications(
  query: NotificationQuery,
  lang: NotificationLanguage,
): Promise<NotificationResult<NotificationPage>> {
  try {
    const value = await getNotifications(query);

    return {
      ok: true,
      value,
    };
  } catch {
    return {
      ok: false,
      error:
        lang === "es"
          ? "No se pudieron cargar las notificaciones."
          : "Unable to load notifications.",
    };
  }
}

export async function loadUnreadNotificationCount(
  projectId: string | undefined,
  lang: NotificationLanguage,
): Promise<NotificationResult<number>> {
  try {
    const value = await getUnreadNotificationCount(projectId);

    return {
      ok: true,
      value,
    };
  } catch {
    return {
      ok: false,
      error:
        lang === "es"
          ? "No se pudo actualizar el contador."
          : "Unable to update the notification count.",
    };
  }
}

export async function mutateNotification(
  mutation: NotificationMutation,
  lang: NotificationLanguage,
): Promise<NotificationResult<string | number>> {
  const es = lang === "es";

  try {
    if (mutation.type === "read_all") {
      const supabase = await getNotificationClient(mutation.projectId);

      const { data, error } = await supabase.rpc(
        "ds_mark_all_notifications_read",
        mutation.projectId
          ? {
              p_project_id: mutation.projectId,
            }
          : {},
      );

      if (error || data === null) {
        throw new Error("Unable to mark notifications as read.");
      }

      return {
        ok: true,
        value: data,
      };
    }

    if (mutation.type !== "read" && mutation.type !== "unread") {
      throw new Error("Invalid notification operation.");
    }

    if (
      typeof mutation.notificationId !== "string" ||
      !UUID_RE.test(mutation.notificationId)
    ) {
      throw new Error("Invalid notification ID.");
    }

    const supabase = await getNotificationClient();

    const args = {
      p_notification_id: mutation.notificationId,
    };

    const { data, error } =
      mutation.type === "read"
        ? await supabase.rpc("ds_mark_notification_read", args)
        : await supabase.rpc("ds_mark_notification_unread", args);

    if (error || typeof data !== "string" || !data) {
      throw new Error("Unable to update notification.");
    }

    return {
      ok: true,
      value: data,
    };
  } catch {
    return {
      ok: false,
      error: es
        ? "No se pudo actualizar la notificación. Intenta nuevamente."
        : "Unable to update the notification. Please try again.",
    };
  }
}
