import {
  Canvas,
  Group,
  Path,
  Picture,
  type SkPath,
  Skia,
} from "@shopify/react-native-skia";
import { Maximize, Minus, Plus } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { IconButton, space, useTheme } from "@/ui";

import { DrawCache, recordScene } from "./draw";
import type { FontCache } from "./fonts";
import {
  boardBounds,
  buildScene,
  type CanvasElement,
  PAPER_DARK,
  PAPER_LIGHT,
} from "./scene";
import { useBoardImages } from "./useBoardImages";
import { BUTTON_ZOOM_STEP, fitView, MAX_ZOOM, MIN_ZOOM } from "./view";

export interface BoardPoint {
  x: number;
  y: number;
}

/**
 * What one finger does on an editable board. Points are in board
 * coordinates; `scale` is the zoom, for touch targets that stay the same
 * size on screen.
 */
export interface CanvasInput {
  /** True to take the drag (draw, move, resize); false pans the board. */
  onDragStart: (point: BoardPoint, scale: number) => boolean;
  onDragMove: (point: BoardPoint, scale: number) => void;
  onDragEnd: (point: BoardPoint, scale: number) => void;
  onTap: (point: BoardPoint, scale: number) => void;
  /** True when handled; otherwise a double-tap zooms to fit. */
  onDoubleTap: (point: BoardPoint, scale: number) => boolean;
}

/** The selection outline and its handles, in board coordinates. */
export interface SelectionOverlay {
  /** Corners of the outline, in order. */
  corners: BoardPoint[];
  /** Resize handles. */
  handles: BoardPoint[];
  /** Middle of the top edge and the outward direction, for the rotate handle. */
  rotate: { from: BoardPoint; direction: BoardPoint } | null;
}

/** How far above the selection the rotate handle sits, in screen points. */
export const ROTATE_HANDLE_GAP = 28;
const HANDLE_RADIUS = 6;
const SELECTION_COLOR = "#0d9488";

interface BoardCanvasProps {
  elements: CanvasElement[];
  fonts: FontCache | null;
  /** Elements a gesture is changing, drawn over the rest (null = removed). */
  draft?: Record<string, CanvasElement | null> | null;
  selection?: SelectionOverlay | null;
  /** Set for an editable board; without it one finger pans. */
  input?: CanvasInput;
}

const noDrag = () => false;

/**
 * A board drawn with Skia. Two fingers pan and pinch to zoom; one finger
 * pans a read-only board or hands its touches to `input` on an editable one.
 */
export function BoardCanvas({
  elements,
  fonts,
  draft = null,
  selection = null,
  input,
}: BoardCanvasProps) {
  const { scheme, colors } = useTheme();
  const dark = scheme === "dark";
  const [cache] = useState(() => new DrawCache());
  const images = useBoardImages(elements);
  const [size, setSize] = useState({ width: 0, height: 0 });

  // The committed board minus whatever the draft replaces is recorded once;
  // the draft is recorded again on every change, which is cheap.
  const draftKey = draft ? Object.keys(draft).sort().join("|") : "";
  const baseElements = useMemo(() => {
    if (!draftKey) return elements;
    const hidden = new Set(draftKey.split("|"));
    return elements.filter((element) => !hidden.has(element.id as string));
  }, [elements, draftKey]);
  const draftElements = useMemo(
    () =>
      draft
        ? Object.values(draft).filter((e): e is CanvasElement => e !== null)
        : [],
    [draft],
  );
  const bounds = useMemo(() => boardBounds(elements), [elements]);
  const lookup = useCallback((id: string) => images.get(id) ?? null, [images]);
  const basePicture = useMemo(() => {
    if (!fonts) return null;
    const scene = buildScene(baseElements, { dark, measure: fonts.measure });
    return recordScene(
      scene,
      bounds ?? { x: 0, y: 0, width: 1, height: 1 },
      fonts,
      lookup,
      cache,
    );
  }, [baseElements, dark, fonts, bounds, lookup, cache]);
  const draftPicture = useMemo(() => {
    if (!fonts || draftElements.length === 0) return null;
    const scene = buildScene(draftElements, { dark, measure: fonts.measure });
    return recordScene(
      scene,
      boardBounds(draftElements) ?? { x: 0, y: 0, width: 1, height: 1 },
      fonts,
      lookup,
      cache,
    );
  }, [draftElements, dark, fonts, lookup, cache]);

  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fitScale = useSharedValue(1);
  const fitX = useSharedValue(0);
  const fitY = useSharedValue(0);
  const width = useSharedValue(0);
  const height = useSharedValue(0);

  // Fit when the board opens (and when the canvas changes size, e.g. on
  // rotation); never because of an edit, which would move the view while
  // drawing. Zoom to fit always uses the latest content.
  const fittedSize = useRef<string | null>(null);
  useEffect(() => {
    if (size.width <= 0 || size.height <= 0) return;
    width.set(size.width);
    height.set(size.height);
    const view = fitView(bounds, size.width, size.height);
    fitScale.set(view.scale);
    fitX.set(view.x);
    fitY.set(view.y);
    const key = `${size.width}x${size.height}`;
    if (fittedSize.current === key) return;
    fittedSize.current = key;
    // An empty board opens at 100%, with its origin near the top left.
    const start = bounds ? view : { scale: 1, x: space(6), y: space(6) };
    scale.set(start.scale);
    x.set(start.x);
    y.set(start.y);
  }, [bounds, size, fitScale, fitX, fitY, width, height, scale, x, y]);

  // The JS thread's copy of the view. Gestures and animations change the
  // shared values on the UI thread; reading them from JS can lag behind,
  // which put shapes in the wrong place after a zoom.
  const view = useRef({ x: 0, y: 0, scale: 1 });
  const setView = useCallback(
    (next: { x: number; y: number; scale: number }) => {
      view.current = next;
    },
    [],
  );
  useAnimatedReaction(
    () => ({ x: x.get(), y: y.get(), scale: scale.get() }),
    (next) => {
      scheduleOnRN(setView, next);
    },
  );

  const toBoard = useCallback(
    (screenX: number, screenY: number): BoardPoint => ({
      x: (screenX - view.current.x) / view.current.scale,
      y: (screenY - view.current.y) / view.current.scale,
    }),
    [],
  );

  const onDragStart = input?.onDragStart ?? noDrag;
  const dragging = useRef<"edit" | "pan" | null>(null);

  const oneFinger = usePanGesture({
    maxPointers: 1,
    runOnJS: true,
    onActivate: (event) => {
      const start = toBoard(
        event.x - event.translationX,
        event.y - event.translationY,
      );
      dragging.current = onDragStart(start, view.current.scale)
        ? "edit"
        : "pan";
      if (dragging.current === "edit") {
        input?.onDragMove(toBoard(event.x, event.y), view.current.scale);
      }
    },
    onUpdate: (event) => {
      if (dragging.current === "pan") {
        const next = {
          ...view.current,
          x: view.current.x + event.changeX,
          y: view.current.y + event.changeY,
        };
        view.current = next;
        x.set(next.x);
        y.set(next.y);
      } else if (dragging.current === "edit") {
        input?.onDragMove(toBoard(event.x, event.y), view.current.scale);
      }
    },
    onDeactivate: (event) => {
      if (dragging.current === "edit") {
        input?.onDragEnd(toBoard(event.x, event.y), view.current.scale);
      }
      dragging.current = null;
    },
  });
  const twoFingers = usePanGesture({
    minPointers: 2,
    onUpdate: (event) => {
      "worklet";
      x.set(x.get() + event.changeX);
      y.set(y.get() + event.changeY);
    },
  });
  const pinch = usePinchGesture({
    onUpdate: (event) => {
      "worklet";
      const next = Math.min(
        Math.max(scale.get() * event.scaleChange, MIN_ZOOM),
        MAX_ZOOM,
      );
      const k = next / scale.get();
      x.set(event.focalX - (event.focalX - x.get()) * k);
      y.set(event.focalY - (event.focalY - y.get()) * k);
      scale.set(next);
    },
  });

  const zoomToFit = useCallback(() => {
    scale.set(withTiming(fitScale.get()));
    x.set(withTiming(fitX.get()));
    y.set(withTiming(fitY.get()));
  }, [scale, x, y, fitScale, fitX, fitY]);

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    runOnJS: true,
    onActivate: (event) => {
      const handled =
        input?.onDoubleTap(toBoard(event.x, event.y), view.current.scale) ??
        false;
      if (!handled) zoomToFit();
    },
  });
  const singleTap = useTapGesture({
    runOnJS: true,
    onActivate: (event) => {
      input?.onTap(toBoard(event.x, event.y), view.current.scale);
    },
  });
  const taps = useExclusiveGestures(doubleTap, singleTap);
  const gestures = useSimultaneousGestures(oneFinger, twoFingers, pinch, taps);

  const transform = useDerivedValue(() => [
    { translateX: x.get() },
    { translateY: y.get() },
    { scale: scale.get() },
  ]);

  // The selection is drawn in screen space so its lines and handles stay
  // the same size at any zoom.
  const outline = useDerivedValue((): SkPath => {
    const path = Skia.PathBuilder.Make();
    if (!selection || selection.corners.length === 0) return path.detach();
    const s = scale.get();
    const ox = x.get();
    const oy = y.get();
    const first = selection.corners[0]!;
    path.moveTo(ox + first.x * s, oy + first.y * s);
    for (let i = 1; i < selection.corners.length; i += 1) {
      const p = selection.corners[i]!;
      path.lineTo(ox + p.x * s, oy + p.y * s);
    }
    path.close();
    if (selection.rotate) {
      const { from, direction } = selection.rotate;
      const sx = ox + from.x * s;
      const sy = oy + from.y * s;
      path.moveTo(sx, sy);
      path.lineTo(
        sx + direction.x * (ROTATE_HANDLE_GAP - HANDLE_RADIUS),
        sy + direction.y * (ROTATE_HANDLE_GAP - HANDLE_RADIUS),
      );
    }
    return path.detach();
  });
  const handles = useDerivedValue((): SkPath => {
    const path = Skia.PathBuilder.Make();
    if (!selection) return path.detach();
    const s = scale.get();
    const ox = x.get();
    const oy = y.get();
    for (const p of selection.handles) {
      path.addCircle(ox + p.x * s, oy + p.y * s, HANDLE_RADIUS);
    }
    if (selection.rotate) {
      const { from, direction } = selection.rotate;
      path.addCircle(
        ox + from.x * s + direction.x * ROTATE_HANDLE_GAP,
        oy + from.y * s + direction.y * ROTATE_HANDLE_GAP,
        HANDLE_RADIUS,
      );
    }
    return path.detach();
  });

  const zoomBy = useCallback(
    (factor: number) => {
      const cx = width.get() / 2;
      const cy = height.get() / 2;
      const current = view.current;
      const next = Math.min(
        Math.max(current.scale * factor, MIN_ZOOM),
        MAX_ZOOM,
      );
      const k = next / current.scale;
      x.set(withTiming(cx - (cx - current.x) * k));
      y.set(withTiming(cy - (cy - current.y) * k));
      scale.set(withTiming(next));
    },
    [width, height, scale, x, y],
  );

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    setSize((previous) =>
      previous.width === w && previous.height === h
        ? previous
        : { width: w, height: h },
    );
  }, []);

  const paper = dark ? PAPER_DARK : PAPER_LIGHT;

  return (
    <View style={[styles.flex, { backgroundColor: paper }]} onLayout={onLayout}>
      <GestureDetector gesture={gestures}>
        <Canvas style={styles.flex} accessibilityLabel="Board canvas">
          <Group transform={transform}>
            {basePicture ? <Picture picture={basePicture} /> : null}
            {draftPicture ? <Picture picture={draftPicture} /> : null}
          </Group>
          {selection ? (
            <>
              <Path
                path={outline}
                style="stroke"
                strokeWidth={1.5}
                color={SELECTION_COLOR}
              />
              <Path path={handles} color={paper} />
              <Path
                path={handles}
                style="stroke"
                strokeWidth={1.5}
                color={SELECTION_COLOR}
              />
            </>
          ) : null}
        </Canvas>
      </GestureDetector>
      <View
        style={[
          styles.controls,
          {
            backgroundColor: colors.backgroundFull,
            borderColor: colors.borderDefault,
          },
        ]}
      >
        <IconButton
          icon={Minus}
          size={36}
          accessibilityLabel="Zoom out"
          onPress={() => zoomBy(1 / BUTTON_ZOOM_STEP)}
        />
        <IconButton
          icon={Maximize}
          size={36}
          accessibilityLabel="Zoom to fit"
          onPress={zoomToFit}
        />
        <IconButton
          icon={Plus}
          size={36}
          accessibilityLabel="Zoom in"
          onPress={() => zoomBy(BUTTON_ZOOM_STEP)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  controls: {
    position: "absolute",
    right: space(2),
    top: space(2),
    flexDirection: "row",
    gap: space(0.5),
    padding: space(0.5),
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
