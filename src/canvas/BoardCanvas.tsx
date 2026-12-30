import { Canvas, Group, Picture } from "@shopify/react-native-skia";
import { Maximize, Minus, Plus } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import {
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { IconButton, space, useTheme } from "@/ui";

import { DrawCache, recordScene } from "./draw";
import { FontCache, useCanvasTypefaces } from "./fonts";
import {
  boardBounds,
  buildScene,
  type CanvasElement,
  PAPER_DARK,
  PAPER_LIGHT,
} from "./scene";
import { useBoardImages } from "./useBoardImages";
import { BUTTON_ZOOM_STEP, fitView, MAX_ZOOM, MIN_ZOOM } from "./view";

interface BoardCanvasProps {
  elements: CanvasElement[];
}

/**
 * A board drawn with Skia that people can pan with one finger, pinch to
 * zoom, and double-tap to fit. Read-only: editing comes in phase 6.
 */
export function BoardCanvas({ elements }: BoardCanvasProps) {
  const { scheme, colors } = useTheme();
  const dark = scheme === "dark";
  const typefaces = useCanvasTypefaces();
  const fonts = useMemo(
    () => (typefaces ? new FontCache(typefaces) : null),
    [typefaces],
  );
  const [cache] = useState(() => new DrawCache());
  const images = useBoardImages(elements);
  const bounds = useMemo(() => boardBounds(elements), [elements]);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const scene = useMemo(
    () =>
      fonts ? buildScene(elements, { dark, measure: fonts.measure }) : null,
    [elements, dark, fonts],
  );
  const picture = useMemo(() => {
    if (!scene || !fonts) return null;
    const area = bounds ?? { x: 0, y: 0, width: 1, height: 1 };
    return recordScene(
      scene,
      area,
      fonts,
      (id) => images.get(id) ?? null,
      cache,
    );
  }, [scene, fonts, bounds, images, cache]);

  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fitScale = useSharedValue(1);
  const fitX = useSharedValue(0);
  const fitY = useSharedValue(0);
  const width = useSharedValue(0);
  const height = useSharedValue(0);

  // Fit the board when it first has a size, and when its content's extent
  // changes (another board, or the first load).
  useEffect(() => {
    if (size.width <= 0 || size.height <= 0) return;
    const view = fitView(bounds, size.width, size.height);
    fitScale.set(view.scale);
    fitX.set(view.x);
    fitY.set(view.y);
    width.set(size.width);
    height.set(size.height);
    scale.set(view.scale);
    x.set(view.x);
    y.set(view.y);
  }, [bounds, size, fitScale, fitX, fitY, width, height, scale, x, y]);

  const pan = usePanGesture({
    maxPointers: 2,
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
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: () => {
      "worklet";
      scale.set(withTiming(fitScale.get()));
      x.set(withTiming(fitX.get()));
      y.set(withTiming(fitY.get()));
    },
  });
  const gestures = useSimultaneousGestures(pan, pinch, doubleTap);

  const transform = useDerivedValue(() => [
    { translateX: x.get() },
    { translateY: y.get() },
    { scale: scale.get() },
  ]);

  const zoomBy = useCallback(
    (factor: number) => {
      const cx = width.get() / 2;
      const cy = height.get() / 2;
      const next = Math.min(Math.max(scale.get() * factor, MIN_ZOOM), MAX_ZOOM);
      const k = next / scale.get();
      x.set(withTiming(cx - (cx - x.get()) * k));
      y.set(withTiming(cy - (cy - y.get()) * k));
      scale.set(withTiming(next));
    },
    [width, height, scale, x, y],
  );
  const zoomToFit = useCallback(() => {
    scale.set(withTiming(fitScale.get()));
    x.set(withTiming(fitX.get()));
    y.set(withTiming(fitY.get()));
  }, [scale, x, y, fitScale, fitX, fitY]);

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
          {picture ? (
            <Group transform={transform}>
              <Picture picture={picture} />
            </Group>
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
    bottom: space(2),
    flexDirection: "row",
    gap: space(0.5),
    padding: space(0.5),
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
