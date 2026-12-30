import { useFocusEffect, useRouter } from "expo-router";
import {
  AlertCircle,
  Bell,
  ChevronDown,
  LayoutGrid,
  LogOut,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  type Board,
  type BoardScope,
  createBoard,
  getUnreadNotificationCount,
  userFacingErrorMessage,
} from "@/api";
import { useSession, useUser } from "@/auth";
import {
  BOARD_NAME_MAX,
  BoardActions,
  BoardCard,
  useBoardList,
} from "@/boards";
import {
  Avatar,
  Button,
  EmptyState,
  IconButton,
  Input,
  LogoMark,
  PromptDialog,
  SegmentedControl,
  Sheet,
  SheetAction,
  Skeleton,
  space,
  Text,
  useTheme,
} from "@/ui";
import { planLimitText } from "@/boards/planLimit";
import { NoWorkspace, useWorkspace } from "@/workspace";

type Tab = Exclude<BoardScope, "trash">;

const TABS: { value: Tab; label: string }[] = [
  { value: "owned", label: "Recent" },
  { value: "favorites", label: "Starred" },
  { value: "shared", label: "Shared" },
];

const EMPTY: Record<Tab, { title: string; body: string }> = {
  owned: { title: "No boards yet", body: "Create a board to start drawing." },
  favorites: {
    title: "No starred boards",
    body: "Star a board to keep it here.",
  },
  shared: {
    title: "Nothing shared with you",
    body: "Boards people share with you appear here.",
  },
};

/** The board list: the active workspace's boards, starred and shared ones. */
export default function Boards() {
  const router = useRouter();
  const { colors } = useTheme();
  const user = useUser();
  const { signOut } = useSession();
  const {
    dashboard,
    needsWorkspace,
    error: workspaceError,
    refresh: refreshWorkspace,
  } = useWorkspace();
  const { width } = useWindowDimensions();
  const columns = width >= 1000 ? 4 : width >= 700 ? 3 : 2;

  const [tab, setTab] = useState<Tab>("owned");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const workspace = dashboard?.activeWorkspace ?? null;
  const list = useBoardList(tab, query, workspace?.id ?? null);
  // Coming back (e.g. from Trash) picks up restored boards and new counts.
  const reloadList = list.refresh;
  const [unread, setUnread] = useState(0);
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      getUnreadNotificationCount().then(setUnread, () => undefined);
      if (focusedOnce.current) {
        void refreshWorkspace();
        void reloadList({ quiet: true });
      }
      focusedOnce.current = true;
    }, [refreshWorkspace, reloadList]),
  );
  const [selected, setSelected] = useState<Board | null>(null);
  const [creating, setCreating] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const capabilities = dashboard?.capabilities;
  const canCreate =
    workspace !== null &&
    workspace.role !== "GUEST" &&
    capabilities?.canCreateBoard === true;
  const limitText = planLimitText(capabilities);
  const name = user.name ?? user.email;

  const onCreated = (board: Board) => {
    if (tab === "owned") list.prepend(board);
    void refreshWorkspace();
  };

  const header = (
    <View style={styles.listHeader}>
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="Search boards"
        accessibilityLabel="Search boards"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="never"
        trailing={
          search ? (
            <Pressable
              onPress={() => setSearch("")}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
            >
              <X size={18} color={colors.iconSecondary} />
            </Pressable>
          ) : (
            <Search size={18} color={colors.iconSecondary} />
          )
        }
      />
      <SegmentedControl
        segments={TABS}
        value={tab}
        onChange={setTab}
        accessibilityLabel="Which boards"
      />
      {tab === "owned" && limitText ? (
        <View
          style={[
            styles.limit,
            { backgroundColor: colors.backgroundSecondary },
          ]}
        >
          <LayoutGrid size={16} color={colors.iconSecondary} />
          <Text variant="body2" tone="secondary" style={styles.flex}>
            {limitText}
          </Text>
        </View>
      ) : null}
    </View>
  );

  const empty = list.loading ? (
    <View style={styles.skeletons}>
      {Array.from({ length: columns * 2 }, (_, i) => (
        <View
          key={i}
          style={{ width: `${100 / columns}%`, padding: space(1.5) }}
        >
          <Skeleton height={150} radius={16} />
        </View>
      ))}
    </View>
  ) : list.error ? (
    <EmptyState
      icon={AlertCircle}
      title="Your boards didn't load"
      body={list.error}
      action={
        <Button
          label="Try again"
          variant="secondary"
          onPress={() => list.refresh()}
        />
      }
    />
  ) : query ? (
    <EmptyState
      icon={Search}
      title="No boards match your search"
      body={`Nothing is called “${query}”.`}
    />
  ) : (
    <EmptyState
      icon={tab === "favorites" ? Star : tab === "shared" ? Users : LayoutGrid}
      title={EMPTY[tab].title}
      body={
        tab === "owned" && !canCreate
          ? "This workspace has no boards yet."
          : EMPTY[tab].body
      }
      action={
        tab === "owned" && canCreate ? (
          <Button
            label="New board"
            icon={Plus}
            onPress={() => setCreating(true)}
          />
        ) : undefined
      }
    />
  );

  if (needsWorkspace) return <NoWorkspace />;
  if (!dashboard && workspaceError) {
    return (
      <SafeAreaView
        style={[
          styles.flex,
          styles.centered,
          { backgroundColor: colors.backgroundFull },
        ]}
      >
        <EmptyState
          icon={AlertCircle}
          title="Your workspace didn't load"
          body={workspaceError}
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={refreshWorkspace}
            />
          }
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: colors.backgroundFull }]}
    >
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.push("/workspaces")}
          disabled={!workspace}
          accessibilityRole="button"
          accessibilityLabel={`Workspace: ${workspace?.name ?? ""}. Switch workspace`}
          style={({ pressed }) => [
            styles.workspace,
            pressed && { opacity: 0.6 },
          ]}
        >
          <LogoMark size={28} />
          <Text
            variant="headline"
            weight="semibold"
            numberOfLines={1}
            style={styles.shrink}
          >
            {workspace?.name ?? (workspaceError ? "SketchFlow" : "")}
          </Text>
          {workspace ? (
            <ChevronDown size={18} color={colors.iconSecondary} />
          ) : null}
        </Pressable>
        <IconButton
          icon={Bell}
          accessibilityLabel={
            unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
          }
          badge={unread}
          onPress={() => router.push("/notifications")}
        />
        <Pressable
          onPress={() => setAccountOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Account"
          hitSlop={6}
        >
          <Avatar name={name} imageUrl={user.image} size={32} />
        </Pressable>
      </View>

      <FlatList
        key={columns}
        data={list.items}
        numColumns={columns}
        keyExtractor={(board) => board.id}
        renderItem={({ item }) => (
          <View style={{ width: `${100 / columns}%`, padding: space(1.5) }}>
            <BoardCard
              board={item}
              showOwner={tab === "shared"}
              onPress={() => router.push(`/board/${item.id}`)}
              onMore={() => setSelected(item)}
            />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          list.loadingMore ? (
            <ActivityIndicator style={styles.footer} />
          ) : undefined
        }
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={list.refreshing}
            onRefresh={() => {
              void refreshWorkspace();
              void list.refresh();
            }}
            tintColor={colors.accent}
          />
        }
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />

      {canCreate && list.items.length > 0 ? (
        <View style={styles.fab} pointerEvents="box-none">
          <Button
            label="New board"
            icon={Plus}
            onPress={() => setCreating(true)}
          />
        </View>
      ) : null}

      <BoardActions
        board={selected}
        onClose={() => setSelected(null)}
        onChanged={(board) =>
          tab === "favorites" && !board.isFavorite
            ? list.remove(board.id)
            : list.replace(board)
        }
        onRemoved={(id) => {
          list.remove(id);
          void refreshWorkspace();
        }}
        onCreated={onCreated}
      />

      <PromptDialog
        visible={creating}
        title="New board"
        label="Name"
        initialValue="Untitled board"
        maxLength={BOARD_NAME_MAX}
        confirmLabel="Create"
        onCancel={() => setCreating(false)}
        onSubmit={async (boardName) => {
          try {
            const board = await createBoard(boardName);
            setCreating(false);
            onCreated(board);
            router.push(`/board/${board.id}`);
          } catch (error) {
            throw new Error(
              userFacingErrorMessage(
                error,
                "We couldn't create the board. Please try again.",
              ),
            );
          }
        }}
      />

      <Sheet
        visible={accountOpen}
        onClose={() => setAccountOpen(false)}
        title={name}
        subtitle={user.email}
      >
        <SheetAction
          label="Trash"
          icon={Trash2}
          onPress={() => {
            setAccountOpen(false);
            router.push("/trash");
          }}
        />
        <SheetAction
          label="Sign out"
          icon={LogOut}
          destructive
          onPress={() => {
            setAccountOpen(false);
            void signOut();
          }}
        />
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centered: { justifyContent: "center" },
  shrink: { flexShrink: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
    paddingHorizontal: space(4),
    paddingVertical: space(2),
  },
  workspace: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
  },
  listHeader: {
    gap: space(3),
    paddingHorizontal: space(1.5),
    paddingBottom: space(2),
  },
  limit: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
    padding: space(3),
    borderRadius: 12,
  },
  listContent: { paddingHorizontal: space(2.5), paddingBottom: space(24) },
  skeletons: { flexDirection: "row", flexWrap: "wrap" },
  footer: { paddingVertical: space(4) },
  fab: {
    position: "absolute",
    right: space(4),
    bottom: space(8),
  },
});
