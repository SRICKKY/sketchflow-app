/**
 * Element maths for editing: what a touch hits, and how moving, resizing
 * and rotating change an element. Pure functions on plain element objects.
 */

import {
  type CanvasElement,
  elementPoints,
  LINE_HEIGHT,
  type Measure,
  wrapText,
} from "@/canvas/scene";

export interface Point {
  x: number;
  y: number;
}

export function num(element: CanvasElement, key: string, fallback = 0): number {
  const value = element[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function str(
  element: CanvasElement,
  key: string,
  fallback = "",
): string {
  const value = element[key];
  return typeof value === "string" ? value : fallback;
}

export function isLinear(element: CanvasElement): boolean {
  return (
    element.type === "line" ||
    element.type === "arrow" ||
    element.type === "freehand"
  );
}

/** Elements drawn inside their container, which go wherever it goes. */
export function isBoundText(element: CanvasElement): boolean {
  return element.type === "text" && typeof element.containerId === "string";
}

function rotateAround(point: Point, center: Point, angle: number): Point {
  if (angle === 0) return point;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

export function center(element: CanvasElement): Point {
  return {
    x: num(element, "x") + num(element, "width") / 2,
    y: num(element, "y") + num(element, "height") / 2,
  };
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t =
    length === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length),
        );
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Whether `point` (board coordinates) touches `element`, give or take `slop`. */
export function hits(
  element: CanvasElement,
  point: Point,
  slop: number,
): boolean {
  if (isLinear(element)) {
    const pts = elementPoints(element).map(([x, y]) => ({ x, y }));
    const reach = slop + num(element, "strokeWidth") / 2;
    if (pts.length === 1) {
      return Math.hypot(point.x - pts[0]!.x, point.y - pts[0]!.y) <= reach;
    }
    for (let i = 1; i < pts.length; i += 1) {
      if (distanceToSegment(point, pts[i - 1]!, pts[i]!) <= reach) return true;
    }
    return false;
  }
  const w = num(element, "width");
  const h = num(element, "height");
  const c = center(element);
  // In the element's own, unrotated frame, relative to its centre.
  const local = rotateAround(point, c, -num(element, "rotation"));
  const dx = local.x - c.x;
  const dy = local.y - c.y;
  const hw = Math.abs(w) / 2;
  const hh = Math.abs(h) / 2;
  switch (element.type) {
    case "ellipse": {
      const rx = hw + slop;
      const ry = hh + slop;
      return (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
    }
    case "diamond":
      return Math.abs(dx) / (hw + slop) + Math.abs(dy) / (hh + slop) <= 1;
    case "frame": {
      // A frame holds other things: only its edge and name select it.
      const inside = Math.abs(dx) <= hw + slop && Math.abs(dy) <= hh + slop;
      const nearEdge = Math.abs(dx) >= hw - slop || Math.abs(dy) >= hh - slop;
      const onName = dy < -hh && dy >= -hh - 24 && Math.abs(dx) <= hw;
      return (inside && nearEdge) || onName;
    }
    default:
      return Math.abs(dx) <= hw + slop && Math.abs(dy) <= hh + slop;
  }
}

function zIndexOf(element: CanvasElement): number {
  return num(element, "zIndex");
}

/**
 * The topmost element under `point`. A shape's label selects the shape,
 * and locked elements are skipped.
 */
export function hitTest(
  elements: CanvasElement[],
  point: Point,
  slop: number,
): CanvasElement | null {
  const byId = new Map(elements.map((e) => [e.id as string, e]));
  const ordered = [...elements].sort((a, b) => zIndexOf(b) - zIndexOf(a));
  for (const element of ordered) {
    if (element.locked === true) continue;
    if (!hits(element, point, slop)) continue;
    if (isBoundText(element)) {
      const container = byId.get(element.containerId as string);
      if (container) return container;
    }
    return element;
  }
  return null;
}

/** The ids `id` brings along when selected: its whole group. */
export function selectionFor(
  elements: CanvasElement[],
  element: CanvasElement,
): string[] {
  const groupId = element.groupId;
  if (typeof groupId === "string" && groupId.length > 0) {
    return elements
      .filter((e) => e.groupId === groupId && !isBoundText(e))
      .map((e) => e.id as string);
  }
  return [element.id as string];
}

// Selection box ----------------------------------------------------------

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Radians. Only a single box element keeps its rotation. */
  rotation: number;
}

function pointsBox(element: CanvasElement): Box {
  const pts = elementPoints(element);
  if (pts.length === 0) {
    return {
      x: num(element, "x"),
      y: num(element, "y"),
      width: 0,
      height: 0,
      rotation: 0,
    };
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    x: minX,
    y: minY,
    width: Math.max(...xs) - minX,
    height: Math.max(...ys) - minY,
    rotation: 0,
  };
}

/** The box around one element, in its own rotation. */
export function elementBox(element: CanvasElement): Box {
  if (isLinear(element)) return pointsBox(element);
  return {
    x: num(element, "x"),
    y: num(element, "y"),
    width: num(element, "width"),
    height: num(element, "height"),
    rotation: num(element, "rotation"),
  };
}

/** The box handles are drawn around: one element's, or all of them, unrotated. */
export function selectionBox(selected: CanvasElement[]): Box | null {
  if (selected.length === 0) return null;
  if (selected.length === 1) return elementBox(selected[0]!);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const element of selected) {
    const box = elementBox(element);
    const c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const corners = [
      { x: box.x, y: box.y },
      { x: box.x + box.width, y: box.y },
      { x: box.x + box.width, y: box.y + box.height },
      { x: box.x, y: box.y + box.height },
    ].map((p) => rotateAround(p, c, box.rotation));
    for (const p of corners) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    rotation: 0,
  };
}

export type Handle =
  "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "rotate";

const HANDLE_SIGNS: Record<Exclude<Handle, "rotate">, [number, number]> = {
  nw: [-1, -1],
  n: [0, -1],
  ne: [1, -1],
  e: [1, 0],
  se: [1, 1],
  s: [0, 1],
  sw: [-1, 1],
  w: [-1, 0],
};

/** How far above the box the rotate handle sits, in screen points. */
export const ROTATE_HANDLE_OFFSET = 28;

/**
 * Where each handle is, in board coordinates. `scale` is the zoom, so the
 * rotate handle stays the same distance away on screen.
 */
export function handlePositions(
  box: Box,
  scale: number,
): { handle: Handle; point: Point }[] {
  const c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const out = (Object.keys(HANDLE_SIGNS) as Exclude<Handle, "rotate">[]).map(
    (handle) => {
      const [sx, sy] = HANDLE_SIGNS[handle];
      return {
        handle: handle as Handle,
        point: rotateAround(
          { x: c.x + (sx * box.width) / 2, y: c.y + (sy * box.height) / 2 },
          c,
          box.rotation,
        ),
      };
    },
  );
  out.push({
    handle: "rotate",
    point: rotateAround(
      { x: c.x, y: box.y - ROTATE_HANDLE_OFFSET / scale },
      c,
      box.rotation,
    ),
  });
  return out;
}

/** The handle within `reach` of `point`, nearest first. */
export function handleAt(
  box: Box,
  scale: number,
  point: Point,
  reach: number,
  allowResize: boolean,
): Handle | null {
  let best: Handle | null = null;
  let bestDistance = reach;
  for (const { handle, point: at } of handlePositions(box, scale)) {
    if (!allowResize && handle !== "rotate") continue;
    const distance = Math.hypot(point.x - at.x, point.y - at.y);
    if (distance <= bestDistance) {
      best = handle;
      bestDistance = distance;
    }
  }
  return best;
}

// Transforms -------------------------------------------------------------

export function moveElement(
  element: CanvasElement,
  dx: number,
  dy: number,
): CanvasElement {
  return { ...element, x: num(element, "x") + dx, y: num(element, "y") + dy };
}

const MIN_SIZE = 4;

/**
 * The box after dragging `handle` of `box` to `pointer`, the opposite side
 * staying put. Works in the box's own rotation.
 */
export function resizeBox(
  box: Box,
  handle: Exclude<Handle, "rotate">,
  pointer: Point,
): Box {
  const [sx, sy] = HANDLE_SIGNS[handle];
  const c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const local = rotateAround(pointer, c, -box.rotation);
  const lx = local.x - c.x;
  const ly = local.y - c.y;
  let minX = -box.width / 2;
  let maxX = box.width / 2;
  let minY = -box.height / 2;
  let maxY = box.height / 2;
  if (sx !== 0) {
    const anchor = -sx * (box.width / 2);
    const edge =
      sx > 0
        ? Math.max(lx, anchor + MIN_SIZE)
        : Math.min(lx, anchor - MIN_SIZE);
    minX = Math.min(anchor, edge);
    maxX = Math.max(anchor, edge);
  }
  if (sy !== 0) {
    const anchor = -sy * (box.height / 2);
    const edge =
      sy > 0
        ? Math.max(ly, anchor + MIN_SIZE)
        : Math.min(ly, anchor - MIN_SIZE);
    minY = Math.min(anchor, edge);
    maxY = Math.max(anchor, edge);
  }
  const width = maxX - minX;
  const height = maxY - minY;
  const newCenter = rotateAround(
    { x: c.x + (minX + maxX) / 2, y: c.y + (minY + maxY) / 2 },
    c,
    box.rotation,
  );
  return {
    x: newCenter.x - width / 2,
    y: newCenter.y - height / 2,
    width,
    height,
    rotation: box.rotation,
  };
}

/** `element` stretched from the selection box `from` to `to` (both unrotated, or its own box). */
export function fitElementToBox(
  element: CanvasElement,
  from: Box,
  to: Box,
): CanvasElement {
  const scaleX = from.width > 0 ? to.width / from.width : 1;
  const scaleY = from.height > 0 ? to.height / from.height : 1;
  const mapX = (x: number) => to.x + (x - from.x) * scaleX;
  const mapY = (y: number) => to.y + (y - from.y) * scaleY;
  if (isLinear(element)) {
    const pts = elementPoints(element).map(([x, y]) => ({
      x: mapX(x),
      y: mapY(y),
    }));
    const origin = pts[0] ?? {
      x: mapX(num(element, "x")),
      y: mapY(num(element, "y")),
    };
    const box = pointsBox({ ...element, x: 0, y: 0, points: pts });
    return {
      ...element,
      x: origin.x,
      y: origin.y,
      width: box.width,
      height: box.height,
      points: pts.map((p) => ({ x: p.x - origin.x, y: p.y - origin.y })),
    };
  }
  const own = elementBox(element);
  // A single element's own box (rotation kept) maps straight across.
  if (
    own.x === from.x &&
    own.y === from.y &&
    own.width === from.width &&
    own.height === from.height
  ) {
    const next: CanvasElement = {
      ...element,
      x: to.x,
      y: to.y,
      width: to.width,
      height: to.height,
    };
    if (element.type === "text") {
      // Corners scale the letters; the box then fits them again.
      const ratio = Math.min(scaleX, scaleY);
      next.fontSize = Math.max(
        4,
        Math.round(num(element, "fontSize", 20) * ratio * 10) / 10,
      );
      if (scaleX !== scaleY) next.autoResize = false;
    }
    return next;
  }
  // Part of a bigger selection: move its centre, scale its size.
  const c = center(element);
  const nc = { x: mapX(c.x), y: mapY(c.y) };
  const width = num(element, "width") * scaleX;
  const height = num(element, "height") * scaleY;
  return {
    ...element,
    x: nc.x - width / 2,
    y: nc.y - height / 2,
    width,
    height,
  };
}

/** The rotation when the rotate handle is dragged to `pointer`, snapped to 15°. */
export function rotationTo(box: Box, pointer: Point): number {
  const c = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  let angle = Math.atan2(pointer.y - c.y, pointer.x - c.x) + Math.PI / 2;
  const step = Math.PI / 12;
  const snapped = Math.round(angle / step) * step;
  if (Math.abs(angle - snapped) < (4 * Math.PI) / 180) angle = snapped;
  const full = Math.PI * 2;
  angle = ((angle % full) + full) % full;
  return angle > Math.PI ? angle - full : angle;
}

/** `element` turned to `rotation` around the selection's centre. */
export function rotateElement(
  element: CanvasElement,
  pivot: Point,
  by: number,
): CanvasElement {
  if (isLinear(element)) {
    const pts = elementPoints(element).map(([x, y]) =>
      rotateAround({ x, y }, pivot, by),
    );
    const origin = pts[0]!;
    return {
      ...element,
      x: origin.x,
      y: origin.y,
      points: pts.map((p) => ({ x: p.x - origin.x, y: p.y - origin.y })),
    };
  }
  const c = rotateAround(center(element), pivot, by);
  return {
    ...element,
    x: c.x - num(element, "width") / 2,
    y: c.y - num(element, "height") / 2,
    rotation: num(element, "rotation") + by,
  };
}

// Labels and connectors --------------------------------------------------

const LABEL_PADDING = 16;
const ARROW_LABEL_MAX_WIDTH = 320;

/** The editor's `getBoundTextMaxWidth` and `getBoundTextMaxHeight`. */
function labelRoom(container: CanvasElement): {
  width: number;
  height: number;
} {
  const w = num(container, "width");
  const h = num(container, "height");
  switch (container.type) {
    case "arrow":
      return { width: ARROW_LABEL_MAX_WIDTH, height: Infinity };
    case "ellipse":
      return {
        width: Math.max(
          Math.round((w / 2) * Math.SQRT2) - LABEL_PADDING * 2,
          24,
        ),
        height: Math.max(
          Math.round((h / 2) * Math.SQRT2) - LABEL_PADDING * 2,
          24,
        ),
      };
    case "diamond":
      return {
        width: Math.max(Math.round(w / 2) - LABEL_PADDING * 2, 24),
        height: Math.max(Math.round(h / 2) - LABEL_PADDING * 2, 24),
      };
    default:
      return {
        width: Math.max(w - LABEL_PADDING * 2, 24),
        height: Math.max(h - LABEL_PADDING * 2, 24),
      };
  }
}

/** The point halfway along a line or arrow, where its label sits. */
export function pathMidpoint(element: CanvasElement): Point {
  const pts = elementPoints(element);
  if (pts.length === 0) return { x: num(element, "x"), y: num(element, "y") };
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    total += Math.hypot(
      pts[i]![0] - pts[i - 1]![0],
      pts[i]![1] - pts[i - 1]![1],
    );
  }
  let left = total / 2;
  for (let i = 1; i < pts.length; i += 1) {
    const [ax, ay] = pts[i - 1]!;
    const [bx, by] = pts[i]!;
    const length = Math.hypot(bx - ax, by - ay);
    if (left <= length && length > 0) {
      const t = left / length;
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
    }
    left -= length;
  }
  const [lx, ly] = pts[pts.length - 1]!;
  return { x: lx, y: ly };
}

/**
 * Measures free text and sizes its box to fit, as the editor does for text
 * that grows with its content.
 */
export function fitTextBox(
  text: CanvasElement,
  measure: Measure,
): CanvasElement {
  const font = {
    family: str(text, "fontFamily", "sans") as Parameters<Measure>[1]["family"],
    bold: text.fontWeight === "bold",
    size: num(text, "fontSize", 20),
  };
  const fixed = text.autoResize === false;
  const lines = wrapText(
    str(text, "text"),
    fixed ? num(text, "width") + 1 : null,
    (line) => measure(line, font),
  );
  const width = Math.max(
    12,
    ...lines.map((line) => measure(line.length > 0 ? line : " ", font)),
  );
  const height = Math.max(lines.length * font.size * LINE_HEIGHT, font.size);
  return {
    ...text,
    width: fixed ? num(text, "width") : Math.ceil(width) + 1,
    height,
  };
}

/** Places a label inside its container, the editor's `layoutBoundText`. */
export function layoutLabel(
  container: CanvasElement,
  text: CanvasElement,
  measure: Measure,
): CanvasElement {
  const font = {
    family: str(text, "fontFamily", "sans") as Parameters<Measure>[1]["family"],
    bold: text.fontWeight === "bold",
    size: num(text, "fontSize", 20),
  };
  const room = labelRoom(container);
  const lines = wrapText(str(text, "text"), room.width, (line) =>
    measure(line, font),
  );
  const measured = Math.max(
    12,
    ...lines.map((line) => measure(line.length > 0 ? line : " ", font)),
  );
  const width = Math.min(Math.ceil(measured) + 1, room.width);
  const minHeight = font.size * LINE_HEIGHT;
  const layoutHeight = Math.max(
    lines.length * font.size * LINE_HEIGHT,
    font.size,
  );
  if (container.type === "arrow") {
    const mid = pathMidpoint(container);
    const height = Math.max(layoutHeight, minHeight);
    return {
      ...text,
      x: mid.x - width / 2,
      y: mid.y - height / 2,
      width,
      height,
      rotation: 0,
      autoResize: true,
    };
  }
  const height = Math.min(Math.max(layoutHeight, minHeight), room.height);
  const boxX = num(container, "x") + (num(container, "width") - room.width) / 2;
  const boxY =
    num(container, "y") + (num(container, "height") - room.height) / 2;
  const align = str(text, "verticalAlign", "middle");
  const y =
    align === "top"
      ? boxY
      : align === "bottom"
        ? boxY + room.height - height
        : boxY + (room.height - height) / 2;
  return {
    ...text,
    x: boxX + (room.width - width) / 2,
    y,
    width,
    height,
    rotation: num(container, "rotation"),
  };
}

/** How a shape changed: where it was and where it is now. */
export interface ShapeChange {
  before: CanvasElement;
  after: CanvasElement;
}

/**
 * Where a point stuck to a shape goes when the shape moves, resizes or
 * rotates: it keeps the same place relative to the shape's box.
 */
export function followShape(point: Point, change: ShapeChange): Point {
  const { before, after } = change;
  const local = rotateAround(point, center(before), -num(before, "rotation"));
  const w = num(before, "width");
  const h = num(before, "height");
  const u = w === 0 ? 0.5 : (local.x - num(before, "x")) / w;
  const v = h === 0 ? 0.5 : (local.y - num(before, "y")) / h;
  return rotateAround(
    {
      x: num(after, "x") + u * num(after, "width"),
      y: num(after, "y") + v * num(after, "height"),
    },
    center(after),
    num(after, "rotation"),
  );
}

function isTranslation(change: ShapeChange): Point | null {
  const { before, after } = change;
  if (
    num(before, "width") !== num(after, "width") ||
    num(before, "height") !== num(after, "height") ||
    num(before, "rotation") !== num(after, "rotation")
  ) {
    return null;
  }
  return {
    x: num(after, "x") - num(before, "x"),
    y: num(after, "y") - num(before, "y"),
  };
}

/**
 * Moves the ends of an arrow or line that are bound to changed shapes.
 * Returns null when neither end is bound to one of them.
 */
export function followBindings(
  arrow: CanvasElement,
  changed: Map<string, ShapeChange>,
): CanvasElement | null {
  const pts = elementPoints(arrow);
  if (pts.length < 2) return null;
  const bound = (key: string) => {
    const binding = arrow[key];
    if (typeof binding !== "object" || binding === null) return null;
    const id = (binding as CanvasElement).elementId;
    return typeof id === "string" ? (changed.get(id) ?? null) : null;
  };
  const start = bound("startBinding");
  const end = bound("endBinding");
  if (!start && !end) return null;
  // Both ends on shapes that slid the same way: move the whole arrow, so
  // its bends keep their shape.
  if (start && end) {
    const a = isTranslation(start);
    const b = isTranslation(end);
    if (a && b && a.x === b.x && a.y === b.y) {
      return moveElement(arrow, a.x, a.y);
    }
  }
  let next = pts.map(([x, y]) => ({ x, y }));
  if (start) next[0] = followShape(next[0]!, start);
  if (end) {
    const last = next.length - 1;
    next[last] = followShape(next[last]!, end);
  }
  // Old bends no longer fit the new ends: route an elbow arrow afresh.
  if (arrow.type === "arrow" && arrow.arrowType === "elbow") {
    const from = next[0]!;
    const to = next[next.length - 1]!;
    next = elbowPoints(to.x - from.x, to.y - from.y).map((p) => ({
      x: from.x + p.x,
      y: from.y + p.y,
    }));
  }
  const origin = next[0]!;
  const xs = next.map((p) => p.x);
  const ys = next.map((p) => p.y);
  return {
    ...arrow,
    x: origin.x,
    y: origin.y,
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    points: next.map((p) => ({ x: p.x - origin.x, y: p.y - origin.y })),
  };
}

/** Elbow points for a freshly drawn arrow: across, down, across. */
export function elbowPoints(dx: number, dy: number): Point[] {
  if (Math.abs(dx) < 1 || Math.abs(dy) < 1) {
    return [
      { x: 0, y: 0 },
      { x: dx, y: dy },
    ];
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return [
      { x: 0, y: 0 },
      { x: dx / 2, y: 0 },
      { x: dx / 2, y: dy },
      { x: dx, y: dy },
    ];
  }
  return [
    { x: 0, y: 0 },
    { x: 0, y: dy / 2 },
    { x: dx, y: dy / 2 },
    { x: dx, y: dy },
  ];
}

/**
 * Moves an arrow's start (or end) from inside `shape` out to its edge,
 * along the arrow's own first (or last) segment, so a connector touches
 * the shape instead of starting in its middle. Elbow arrows stay square
 * because each end only slides along its segment.
 */
export function trimToOutline(
  arrow: CanvasElement,
  shape: CanvasElement,
  end: "start" | "end",
): CanvasElement {
  const pts = elementPoints(arrow).map(([x, y]) => ({ x, y }));
  if (pts.length < 2) return arrow;
  const i = end === "start" ? 0 : pts.length - 1;
  const j = end === "start" ? 1 : pts.length - 2;
  const inside = pts[i]!;
  const toward = pts[j]!;
  if (!hits(shape, inside, 0) || hits(shape, toward, 0)) return arrow;
  // The outline lies between the two: halve the gap until it's tiny.
  let lo = 0;
  let hi = 1;
  for (let step = 0; step < 24; step += 1) {
    const mid = (lo + hi) / 2;
    const p = {
      x: inside.x + (toward.x - inside.x) * mid,
      y: inside.y + (toward.y - inside.y) * mid,
    };
    if (hits(shape, p, 0)) lo = mid;
    else hi = mid;
  }
  pts[i] = {
    x: inside.x + (toward.x - inside.x) * hi,
    y: inside.y + (toward.y - inside.y) * hi,
  };
  const origin = pts[0]!;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    ...arrow,
    x: origin.x,
    y: origin.y,
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    points: pts.map((p) => ({ x: p.x - origin.x, y: p.y - origin.y })),
  };
}
