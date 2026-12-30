import { useRouter } from "expo-router";
import { AlertCircle, Bell, ChevronLeft } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  boardIdFromHref,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
  type NotificationPage,
  userFacingErrorMessage,
} from "@/api";
import { timeAgo } from "@/lib/time";
import {
  Avatar,
  Button,
  EmptyState,
  IconButton,
  space,
  Text,
  useTheme,
} from "@/ui";

const LOAD_ERROR = "We couldn't load your notifications. Please try again.";

/** Sharing, comments and workspace news, newest first. */
export default function NotificationsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [page, setPage] = useState<NotificationPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const show = useCallback((next: NotificationPage) => {
    setPage(next);
    setError(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    listNotifications({}, controller.signal).then(show, (caught) => {
      if (!controller.signal.aborted) {
        setError(userFacingErrorMessage(caught, LOAD_ERROR));
      }
    });
    return () => controller.abort();
  }, [show]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      show(await listNotifications());
    } catch (caught) {
      setError(userFacingErrorMessage(caught, LOAD_ERROR));
    } finally {
      setRefreshing(false);
    }
  };

  const loadMore = async () => {
    if (!page?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await listNotifications({ cursor: page.nextCursor });
      setPage((prev) =>
        prev
          ? {
              ...prev,
              items: [
                ...prev.items,
                ...next.items.filter(
                  (n) => !prev.items.some((p) => p.id === n.id),
                ),
              ],
              nextCursor: next.nextCursor,
            }
          : next,
      );
    } catch {
      // Scrolling to the end again retries.
    } finally {
      setLoadingMore(false);
    }
  };

  const markRead = (id: string, readAt: string) =>
    setPage((prev) =>
      prev
        ? {
            ...prev,
            unreadCount: Math.max(0, prev.unreadCount - 1),
            items: prev.items.map((n) => (n.id === id ? { ...n, readAt } : n)),
          }
        : prev,
    );

  const open = (item: NotificationItem) => {
    if (!item.readAt) {
      markRead(item.id, new Date().toISOString());
      markNotificationRead(item.id).catch(() => undefined);
    }
    const boardId = boardIdFromHref(item.href);
    if (boardId) router.push(`/board/${boardId}`);
  };

  const readAll = async () => {
    if (!page?.readAllBefore) return;
    const now = new Date().toISOString();
    setPage((prev) =>
      prev
        ? {
            ...prev,
            unreadCount: 0,
            items: prev.items.map((n) => ({ ...n, readAt: n.readAt ?? now })),
          }
        : prev,
    );
    try {
      await markAllNotificationsRead(page.readAllBefore);
    } catch {
      void refresh();
    }
  };

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: colors.backgroundFull }]}
    >
      <View style={styles.header}>
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel="Back"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/")
          }
        />
        <Text
          variant="headline"
          weight="semibold"
          accessibilityRole="header"
          style={styles.flex}
        >
          Notifications
        </Text>
        {page && page.unreadCount > 0 ? (
          <Button
            label="Mark all read"
            variant="ghost"
            size="small"
            onPress={readAll}
          />
        ) : null}
      </View>
      <FlatList
        data={page?.items ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => open(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.readAt ? "" : "Unread. "}${item.message}`}
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: pressed
                  ? colors.backgroundSecondary
                  : item.readAt
                    ? "transparent"
                    : colors.ghostBackground,
              },
            ]}
          >
            <Avatar
              name={item.actor?.name ?? "SketchFlow"}
              imageUrl={item.actor?.image ?? null}
              size={36}
            />
            <View style={styles.text}>
              <Text weight={item.readAt ? "regular" : "medium"}>
                {item.message}
              </Text>
              {item.excerpt ? (
                <Text variant="body2" tone="secondary" numberOfLines={2}>
                  “{item.excerpt}”
                </Text>
              ) : null}
              <Text variant="caption1" tone="tertiary">
                {timeAgo(item.createdAt)}
              </Text>
            </View>
            {item.readAt ? null : (
              <View style={[styles.dot, { backgroundColor: colors.accent }]} />
            )}
          </Pressable>
        )}
        ListEmptyComponent={
          !page && !error ? (
            <ActivityIndicator style={styles.loading} />
          ) : error && !page ? (
            <EmptyState
              icon={AlertCircle}
              title="Notifications didn't load"
              body={error}
              action={
                <Button
                  label="Try again"
                  variant="secondary"
                  onPress={refresh}
                />
              }
            />
          ) : (
            <EmptyState
              icon={Bell}
              title="You're all caught up"
              body="When someone shares a board or comments, you'll see it here."
            />
          )
        }
        ListFooterComponent={
          loadingMore ? <ActivityIndicator style={styles.loading} /> : undefined
        }
        onEndReached={loadMore}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.accent}
          />
        }
        contentContainerStyle={styles.content}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(1),
    paddingLeft: space(2),
    paddingRight: space(4),
    paddingVertical: space(1),
  },
  content: { paddingHorizontal: space(2), paddingBottom: space(10) },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space(3),
    padding: space(3),
    borderRadius: 16,
  },
  text: { flex: 1, gap: space(1) },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: space(2) },
  loading: { paddingVertical: space(8) },
});
