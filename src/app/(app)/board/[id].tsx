import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, CloudOff, PencilRuler } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  type Board,
  type BoardSnapshot,
  getBoard,
  getBoardSnapshot,
  userFacingErrorMessage,
} from "@/api";
import { BoardCanvas } from "@/canvas";
import { Button, EmptyState, IconButton, space, Text, useTheme } from "@/ui";

type Load =
  | { key: string; kind: "ready"; snapshot: BoardSnapshot }
  | { key: string; kind: "error"; message: string };

/** A board, drawn read-only: pan, pinch to zoom, double-tap to fit. */
export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [board, setBoard] = useState<Board | null>(null);
  const [load, setLoad] = useState<Load | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${id}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getBoard(id, controller.signal).then(setBoard, () => {
      // The name is optional; the snapshot reports the error.
    });
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    getBoardSnapshot(id, controller.signal).then(
      (snapshot) => setLoad({ key, kind: "ready", snapshot }),
      (caught) => {
        if (controller.signal.aborted) return;
        setLoad({
          key,
          kind: "error",
          message: userFacingErrorMessage(
            caught,
            "We couldn't open this board.",
          ),
        });
      },
    );
    return () => controller.abort();
  }, [id, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = load?.key === key ? load : null;

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaView
        edges={["top"]}
        style={[styles.flex, { backgroundColor: colors.backgroundFull }]}
      >
        <View style={[styles.header, { borderBottomColor: colors.separator }]}>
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
            numberOfLines={1}
            style={styles.flex}
          >
            {board?.name ?? ""}
          </Text>
        </View>
        {current?.kind === "ready" ? (
          current.snapshot.elements.length > 0 ? (
            <BoardCanvas elements={current.snapshot.elements} />
          ) : (
            <EmptyState
              icon={PencilRuler}
              title="This board is empty"
              body="Shapes, text and images added on the web appear here."
            />
          )
        ) : current?.kind === "error" ? (
          <EmptyState
            icon={CloudOff}
            title={current.message}
            action={
              <Button label="Try again" variant="secondary" onPress={retry} />
            }
          />
        ) : (
          <View style={styles.center}>
            <ActivityIndicator accessibilityLabel="Loading board" />
          </View>
        )}
      </SafeAreaView>
    </GestureHandlerRootView>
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
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
