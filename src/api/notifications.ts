import { apiRequest } from "./http";
import { invalidResponse, isRecord } from "./parse";

export type NotificationItem = {
  id: string;
  type: string;
  message: string;
  /** A path in the web app, e.g. /board/abc. */
  href: string;
  createdAt: string;
  readAt: string | null;
  actor?: { name: string; image: string | null } | null;
  resourceName?: string;
  excerpt?: string | null;
};

export type NotificationPage = {
  items: NotificationItem[];
  nextCursor: string | null;
  unreadCount: number;
  /** Pass to markAllNotificationsRead so later ones stay unread. */
  readAllBefore: string | null;
};

const isItem = (value: unknown): value is NotificationItem =>
  isRecord(value) &&
  typeof value.id === "string" &&
  typeof value.message === "string" &&
  typeof value.href === "string" &&
  typeof value.createdAt === "string";

export async function listNotifications(
  input: { cursor?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<NotificationPage> {
  const params = new URLSearchParams({
    filter: "all",
    limit: String(input.limit ?? 20),
  });
  if (input.cursor) params.set("cursor", input.cursor);
  const body = await apiRequest<unknown>(`/notifications?${params}`, {
    signal,
  });
  if (
    !isRecord(body) ||
    !Array.isArray(body.items) ||
    !body.items.every(isItem)
  ) {
    throw invalidResponse("notifications");
  }
  return {
    items: body.items.map((item) => ({ ...item, readAt: item.readAt ?? null })),
    nextCursor: typeof body.nextCursor === "string" ? body.nextCursor : null,
    unreadCount: Number(body.unreadCount ?? 0),
    readAllBefore:
      typeof body.readAllBefore === "string" ? body.readAllBefore : null,
  };
}

export async function getUnreadNotificationCount(
  signal?: AbortSignal,
): Promise<number> {
  const body = await apiRequest<unknown>("/notifications/unread-count", {
    signal,
  });
  if (!isRecord(body) || typeof body.unreadCount !== "number") {
    throw invalidResponse("notifications");
  }
  return body.unreadCount;
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiRequest(`/notifications/${encodeURIComponent(id)}`, {
    method: "PATCH",
  });
}

export async function markAllNotificationsRead(
  readAllBefore: string,
): Promise<void> {
  await apiRequest("/notifications/read-all", {
    method: "POST",
    json: { readAllBefore },
  });
}

/** The board id in a notification's link, if it points at a board. */
export function boardIdFromHref(href: string): string | null {
  const match = /^\/board\/([\w-]+)/.exec(href);
  return match ? match[1] : null;
}
