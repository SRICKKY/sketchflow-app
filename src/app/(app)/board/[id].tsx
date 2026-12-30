import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ChevronLeft,
  CloudOff,
  PencilRuler,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react-native";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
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
import { useFontCache } from "@/canvas/fonts";
import type { CanvasElement } from "@/canvas/scene";
import { type DrawStyle } from "@/editor/elements";
import { num, str } from "@/editor/geometry";
import { StylePanel } from "@/editor/StylePanel";
import type { SaveStatus } from "@/editor/sync";
import { Toolbar } from "@/editor/Toolbar";
import { useBoardEditor } from "@/editor/useBoardEditor";
import {
  Button,
  Chip,
  EmptyState,
  IconButton,
  PromptDialog,
  space,
  Text,
  useTheme,
} from "@/ui";

type Load =
  | { key: string; kind: "ready"; snapshot: BoardSnapshot }
  | { key: string; kind: "error"; message: string };

/** A board: editable for its owner and editors, view-only otherwise. */
export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const [board, setBoard] = useState<Board | null>(null);
  const [boardFailed, setBoardFailed] = useState(false);
  const [load, setLoad] = useState<Load | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${id}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getBoard(id, controller.signal).then(setBoard, () => {
      if (!controller.signal.aborted) setBoardFailed(true);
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
  // Edit once we know the role; without it the board stays view-only.
  const editable = board !== null && board.role !== "VIEWER" && !board.locked;
  const knowsRole = board !== null || boardFailed;

  let body: ReactNode;
  if (current?.kind === "ready" && knowsRole) {
    body = editable ? (
      <EditableBoard
        key={key}
        boardId={id}
        name={board?.name ?? ""}
        snapshot={current.snapshot}
      />
    ) : (
      <ReadOnlyBoard
        name={board?.name ?? ""}
        locked={board?.locked ?? false}
        elements={current.snapshot.elements}
      />
    );
  } else if (current?.kind === "error") {
    body = (
      <>
        <BoardHeader title={board?.name ?? ""} />
        <EmptyState
          icon={CloudOff}
          title={current.message}
          action={
            <Button label="Try again" variant="secondary" onPress={retry} />
          }
        />
      </>
    );
  } else {
    body = (
      <>
        <BoardHeader title={board?.name ?? ""} />
        <View style={styles.center}>
          <ActivityIndicator accessibilityLabel="Loading board" />
        </View>
      </>
    );
  }

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaView
        edges={["top"]}
        style={[styles.flex, { backgroundColor: colors.backgroundFull }]}
      >
        {body}
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

function BoardHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View style={[styles.header, { borderBottomColor: colors.separator }]}>
      <IconButton
        icon={ChevronLeft}
        accessibilityLabel="Back"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
      />
      <View style={styles.flex}>
        <Text variant="headline" weight="semibold" numberOfLines={1}>
          {title}
        </Text>
        {subtitle}
      </View>
      {children}
    </View>
  );
}

function ReadOnlyBoard({
  name,
  locked,
  elements,
}: {
  name: string;
  locked: boolean;
  elements: CanvasElement[];
}) {
  const fonts = useFontCache();
  return (
    <>
      <BoardHeader title={name}>
        <Chip label={locked ? "Locked" : "View only"} />
      </BoardHeader>
      {elements.length > 0 ? (
        <BoardCanvas elements={elements} fonts={fonts} />
      ) : (
        <EmptyState
          icon={PencilRuler}
          title="This board is empty"
          body="Shapes, text and images added to it appear here."
        />
      )}
    </>
  );
}

function statusText(status: SaveStatus): string {
  switch (status.kind) {
    case "saving":
      return "Saving…";
    case "offline":
      return "Offline. Retrying…";
    case "failed":
      return "Not saved";
    default:
      return "Saved";
  }
}

function EditableBoard({
  boardId,
  name,
  snapshot,
}: {
  boardId: string;
  name: string;
  snapshot: BoardSnapshot;
}) {
  const fonts = useFontCache();
  const { colors } = useTheme();
  const editor = useBoardEditor({ boardId, snapshot, fonts });
  const { state, status } = editor;
  const [styleOpen, setStyleOpen] = useState(false);

  const selected = useMemo(
    () =>
      editor.visible.filter((e) => state.selection.includes(e.id as string)),
    [editor.visible, state.selection],
  );
  // The panel shows the selection's own style when one thing is selected.
  const shownStyle = useMemo((): DrawStyle => {
    const first = selected[0];
    if (selected.length !== 1 || !first) return state.style;
    return {
      ...state.style,
      strokeColor: str(first, "strokeColor", state.style.strokeColor),
      backgroundColor: str(
        first,
        "backgroundColor",
        state.style.backgroundColor,
      ),
      strokeWidth: num(first, "strokeWidth", state.style.strokeWidth),
      strokeStyle: str(
        first,
        "strokeStyle",
        state.style.strokeStyle,
      ) as DrawStyle["strokeStyle"],
      roughness: num(first, "roughness", state.style.roughness),
      fontSize: num(first, "fontSize", state.style.fontSize),
      fontFamily: str(
        first,
        "fontFamily",
        state.style.fontFamily,
      ) as DrawStyle["fontFamily"],
    };
  }, [selected, state.style]);
  const textTypes = new Set(["text", "note"]);
  const hasText =
    selected.length === 0
      ? state.tool === "text" ||
        state.tool === "note" ||
        state.tool === "select"
      : selected.some(
          (e) => textTypes.has(e.type as string) || e.type !== "freehand",
        );
  const hasShapes =
    selected.length === 0 || selected.some((e) => e.type !== "text");

  return (
    <>
      <BoardHeader
        title={name}
        subtitle={
          <Text
            variant="caption1"
            tone={status.kind === "failed" ? "error" : "secondary"}
            accessibilityLiveRegion="polite"
          >
            {statusText(status)}
          </Text>
        }
      >
        {state.selection.length > 0 ? (
          <IconButton
            icon={Trash2}
            accessibilityLabel="Delete"
            onPress={editor.deleteSelection}
          />
        ) : null}
        <IconButton
          icon={Undo2}
          accessibilityLabel="Undo"
          disabled={state.undoStack.length === 0}
          onPress={editor.undo}
        />
        <IconButton
          icon={Redo2}
          accessibilityLabel="Redo"
          disabled={state.redoStack.length === 0}
          onPress={editor.redo}
        />
      </BoardHeader>
      {status.kind === "failed" ? (
        <View
          style={[
            styles.banner,
            { backgroundColor: colors.backgroundSecondary },
          ]}
        >
          <Text variant="caption1" tone="error">
            {status.message}
          </Text>
        </View>
      ) : null}
      <BoardCanvas
        elements={state.elements}
        fonts={fonts}
        draft={state.draft}
        selection={editor.overlay}
        input={editor.input}
      />
      <Toolbar
        tool={state.tool}
        onTool={editor.setTool}
        onStyle={() => setStyleOpen(true)}
      />
      <StylePanel
        visible={styleOpen}
        onClose={() => setStyleOpen(false)}
        style={shownStyle}
        hasShapes={hasShapes}
        hasText={hasText}
        onChange={editor.applyStyle}
      />
      <PromptDialog
        visible={editor.textEdit !== null}
        title={editor.textEdit?.title ?? ""}
        label="Text"
        initialValue={editor.textEdit?.initialValue ?? ""}
        confirmLabel={editor.textEdit?.confirmLabel ?? "Done"}
        multiline
        maxLength={2000}
        onCancel={editor.closeTextEdit}
        onSubmit={async (value) => {
          editor.textEdit?.submit(value);
          editor.closeTextEdit();
        }}
      />
    </>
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
  banner: { paddingHorizontal: space(4), paddingVertical: space(2) },
});
