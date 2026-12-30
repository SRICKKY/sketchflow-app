import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Ellipse, Polygon, Polyline, Rect } from "react-native-svg";

import { getBoardSnapshot } from "@/api";
import { Skeleton, useTheme } from "@/ui";

import { adaptInk, buildThumbnail, type Thumbnail } from "./thumbnail";

/** Thumbnails already drawn, by board and last edit, so scrolling back is instant. */
const cache = new Map<string, Thumbnail | null>();
const MAX_CACHED = 200;

function remember(key: string, thumbnail: Thumbnail | null) {
  if (cache.size >= MAX_CACHED) {
    cache.delete(cache.keys().next().value as string);
  }
  cache.set(key, thumbnail);
}

type Props = {
  boardId: string;
  /** A new edit draws the thumbnail again. */
  updatedAt: string;
  /** Trashed boards can't be read, so they get no thumbnail. */
  enabled?: boolean;
};

/** A small drawing of the board, from its current elements. */
export function BoardThumbnail({ boardId, updatedAt, enabled = true }: Props) {
  const { colors, scheme } = useTheme();
  const key = `${boardId}:${updatedAt}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    thumbnail: Thumbnail | null;
  } | null>(() =>
    cache.has(key) ? { key, thumbnail: cache.get(key) ?? null } : null,
  );

  useEffect(() => {
    if (!enabled || cache.has(key)) return;
    const controller = new AbortController();
    getBoardSnapshot(boardId, controller.signal)
      .then((snapshot) => buildThumbnail(snapshot.elements))
      .catch(() => null)
      .then((thumbnail) => {
        if (controller.signal.aborted) return;
        remember(key, thumbnail);
        setLoaded({ key, thumbnail });
      });
    return () => controller.abort();
  }, [boardId, key, enabled]);

  const current =
    loaded?.key === key
      ? loaded
      : cache.has(key)
        ? { key, thumbnail: cache.get(key) ?? null }
        : null;
  const dark = scheme === "dark";

  return (
    <View
      style={[styles.frame, { backgroundColor: colors.backgroundSecondary }]}
    >
      {!enabled ? null : !current ? (
        <Skeleton width="100%" height={999} radius={0} />
      ) : current.thumbnail ? (
        <Svg
          width="100%"
          height="100%"
          viewBox={current.thumbnail.viewBox}
          preserveAspectRatio="xMidYMid meet"
          style={styles.svg}
        >
          {current.thumbnail.shapes.map((shape, index) => {
            const stroke = adaptInk(shape.stroke, dark) ?? "none";
            const fill = shape.fill ?? "none";
            const common = {
              stroke,
              fill,
              strokeWidth: 1.5,
              vectorEffect: "non-scaling-stroke" as const,
              strokeLinejoin: "round" as const,
              strokeLinecap: "round" as const,
            };
            if (shape.kind === "polyline" || shape.kind === "polygon") {
              const transform = shape.rotate
                ? `rotate(${shape.rotate} ${shape.cx} ${shape.cy})`
                : undefined;
              const Shape = shape.kind === "polyline" ? Polyline : Polygon;
              return (
                <Shape
                  key={index}
                  points={shape.points}
                  transform={transform}
                  {...common}
                  fill={shape.kind === "polyline" ? "none" : fill}
                />
              );
            }
            const cx = shape.x + shape.width / 2;
            const cy = shape.y + shape.height / 2;
            const transform = shape.rotate
              ? `rotate(${shape.rotate} ${cx} ${cy})`
              : undefined;
            return shape.kind === "ellipse" ? (
              <Ellipse
                key={index}
                cx={cx}
                cy={cy}
                rx={shape.width / 2}
                ry={shape.height / 2}
                transform={transform}
                {...common}
              />
            ) : (
              <Rect
                key={index}
                x={shape.x}
                y={shape.y}
                width={shape.width}
                height={shape.height}
                rx={shape.rx}
                transform={transform}
                {...common}
              />
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: "hidden" },
  svg: { padding: 8 },
});
