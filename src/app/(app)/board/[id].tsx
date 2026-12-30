import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, PencilRuler } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { type Board, getBoard, userFacingErrorMessage } from "@/api";
import { EmptyState, IconButton, space, Text, useTheme } from "@/ui";

/** A board. Phase 5 draws the canvas here; for now it shows the name. */
export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getBoard(id, controller.signal).then(setBoard, (caught) => {
      if (!controller.signal.aborted) {
        setError(
          userFacingErrorMessage(caught, "We couldn't open this board."),
        );
      }
    });
    return () => controller.abort();
  }, [id]);

  return (
    <SafeAreaView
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
          numberOfLines={1}
          style={styles.flex}
        >
          {board?.name ?? ""}
        </Text>
      </View>
      <EmptyState
        icon={PencilRuler}
        title={error ?? "The canvas is on its way"}
        body={
          error
            ? undefined
            : "Viewing and drawing on boards comes in the next update of the app."
        }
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
    paddingHorizontal: space(2),
    paddingVertical: space(1),
  },
});
