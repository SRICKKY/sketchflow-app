import { useRouter } from "expo-router";
import {
  AlertCircle,
  ChevronLeft,
  RotateCcw,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  type Board,
  deleteBoardForever,
  restoreBoard,
  userFacingErrorMessage,
} from "@/api";
import { BoardCard, useBoardList } from "@/boards";
import {
  Button,
  EmptyState,
  IconButton,
  Sheet,
  SheetAction,
  space,
  Text,
  useTheme,
} from "@/ui";
import { useWorkspace } from "@/workspace";

/** Boards the user moved to Trash: restore them or delete them for good. */
export default function TrashScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { dashboard, refresh: refreshWorkspace } = useWorkspace();
  const { width } = useWindowDimensions();
  const columns = width >= 1000 ? 4 : width >= 700 ? 3 : 2;
  const list = useBoardList("trash", "", dashboard?.activeWorkspace.id ?? null);
  const [selected, setSelected] = useState<Board | null>(null);

  const fail = (error: unknown, fallback: string) =>
    Alert.alert(
      "Something went wrong",
      userFacingErrorMessage(error, fallback),
    );

  const restore = async (board: Board) => {
    try {
      await restoreBoard(board.id);
      list.remove(board.id);
      void refreshWorkspace();
    } catch (error) {
      fail(error, "We couldn't restore the board. Please try again.");
    }
  };

  const confirmDelete = (board: Board) =>
    Alert.alert(
      `Delete “${board.name}” forever?`,
      "The board and everything on it will be gone. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete forever",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteBoardForever(board.id);
              list.remove(board.id);
              void refreshWorkspace();
            } catch (error) {
              fail(error, "We couldn't delete the board. Please try again.");
            }
          },
        },
      ],
    );

  const act = (action: (board: Board) => void) => () => {
    if (!selected) return;
    const board = selected;
    setSelected(null);
    action(board);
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
        <Text variant="headline" weight="semibold" accessibilityRole="header">
          Trash
        </Text>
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
              trashed
              onPress={() => setSelected(item)}
              onMore={() => setSelected(item)}
            />
          </View>
        )}
        ListHeaderComponent={
          list.items.length > 0 ? (
            <Text variant="body2" tone="secondary" style={styles.note}>
              Boards stay here until you restore them or delete them forever.
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          list.loading ? (
            <ActivityIndicator style={styles.loading} />
          ) : list.error ? (
            <EmptyState
              icon={AlertCircle}
              title="Trash didn't load"
              body={list.error}
              action={
                <Button
                  label="Try again"
                  variant="secondary"
                  onPress={() => list.refresh()}
                />
              }
            />
          ) : (
            <EmptyState
              icon={Trash2}
              title="Trash is empty"
              body="Boards you move to Trash appear here."
            />
          )
        }
        onEndReached={list.loadMore}
        refreshControl={
          <RefreshControl
            refreshing={list.refreshing}
            onRefresh={list.refresh}
            tintColor={colors.accent}
          />
        }
        contentContainerStyle={styles.content}
      />
      <Sheet
        visible={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.name}
      >
        <SheetAction label="Restore" icon={RotateCcw} onPress={act(restore)} />
        <SheetAction
          label="Delete forever"
          icon={Trash2}
          destructive
          onPress={act(confirmDelete)}
        />
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(1),
    paddingHorizontal: space(2),
    paddingVertical: space(1),
  },
  note: { paddingHorizontal: space(1.5), paddingBottom: space(2) },
  content: { paddingHorizontal: space(2.5), paddingBottom: space(10) },
  loading: { paddingVertical: space(12) },
});
