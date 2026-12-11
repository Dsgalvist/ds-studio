import type { Database } from "@/shared/types/database.types";

type Functions = Database["public"]["Functions"];

export type Notification =
  Functions["ds_get_my_notifications"]["Returns"][number];

export type NotificationLanguage = "es" | "en";

export type NotificationFilter = "all" | "unread" | "read";

export type NotificationCursor = {
  createdAt: string;
  id: string;
};

export type NotificationPage = {
  items: Notification[];
  unreadCount: number;
  nextCursor: NotificationCursor | null;
};

export type NotificationQuery = {
  projectId?: string;
  filter?: NotificationFilter;
  cursor?: NotificationCursor;
};

export type NotificationResult<T> =
  | {
      ok: true;
      value: T;
    }
  | {
      ok: false;
      error: string;
    };

export type NotificationMutation =
  | {
      type: "read";
      notificationId: string;
    }
  | {
      type: "unread";
      notificationId: string;
    }
  | {
      type: "read_all";
      projectId?: string;
    };
