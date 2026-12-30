/**
 * Turns a board's elements into a list of things to draw: paths, text,
 * images and icons, in drawing order and in board coordinates.
 *
 * This is a port of the backend's `render_board` (`routes/mcp/render.rs`),
 * which itself follows the web editor's canvas renderers, so a board looks
 * the same in the app, on the web and in the server's PNG renders. It knows
 * nothing about Skia: the renderer (`BoardCanvas.tsx`) draws what it returns,
 * and text is measured through the `measure` callback.
 */

import {
  ellipseOutline,
  outlinePathData,
  polygonOutline,
  roughAmplitude,
  roughen,
  roundedRectOutline,
  type OutlinePoint,
} from "./rough";
import { themedColor } from "./themeColors";

/** A canvas element as the API sends it; see the backend's editor/schema.rs. */
export type CanvasElement = Record<string, unknown>;

export const FONT_FAMILIES = [
  "sans",
  "serif",
  "mono",
  "sketch",
  "display",
  "script",
  "heading",
] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export interface FontSpec {
  family: FontFamily;
  bold: boolean;
  size: number;
}

/** The advance width of `text`, as the canvas's `measureText` gives it. */
export type Measure = (text: string, font: FontSpec) => number;

export interface Rotation {
  /** Radians, clockwise. */
  angle: number;
  cx: number;
  cy: number;
}

export type Fill =
  | { kind: "solid"; color: string }
  /** Diagonal lines on a 7px grid; `cross` adds the other diagonal. */
  | { kind: "hatch"; color: string; cross: boolean; width: number };

export interface Stroke {
  color: string;
  width: number;
  /** Dash intervals, or null for a solid line. */
  dash: number[] | null;
}

/** A frame's outline: what falls outside it is not drawn. */
export interface Clip {
  d: string;
  rotation: Rotation | null;
}

interface Common {
  opacity: number;
  rotation: Rotation | null;
  clip: Clip | null;
}

export interface PathDrawable extends Common {
  kind: "path";
  /** SVG path data. */
  d: string;
  fill: Fill | null;
  stroke: Stroke | null;
}

export interface TextDrawable extends Common {
  kind: "text";
  lines: string[];
  font: FontSpec;
  italic: boolean;
  underline: boolean;
  color: string;
  lineHeight: number;
  /** Where lines start (left), centre (center) or end (right). */
  x: number;
  align: "left" | "center" | "right";
  /** The top of the first line box, or its baseline. */
  y: number;
  yIs: "top" | "baseline";
}

export interface ImageDrawable extends Common {
  kind: "image";
  assetId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Drawn until the image has loaded, or if it can't. */
  placeholder: string;
}

export interface SvgDrawable extends Common {
  kind: "svg";
  markup: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Drawable =
  PathDrawable | TextDrawable | ImageDrawable | SvgDrawable;

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PAPER_LIGHT = "#f3efe7";
export const PAPER_DARK = "#1c1917";
export const LINE_HEIGHT = 1.3;
const NOTE_PADDING = 14;
const NOTE_LINE_HEIGHT = 1.35;
const NOTE_INK = "#1c1917";
const NOTE_DATE_SIZE = 11;
const FRAME_LABEL_SIZE = 13;
const TEXT_BACKGROUND_PADDING = 4;
const IMAGE_PLACEHOLDER = "#e7e5e4";
/** The editor's `BOUND_TEXT_PADDING` and `ARROW_LABEL_MAX_WIDTH`. */
const LABEL_PADDING = 16;
const ARROW_LABEL_MAX_WIDTH = 320;

// Reading element fields ------------------------------------------------

function num(element: CanvasElement, key: string, fallback = 0): number {
  const value = element[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function str(element: CanvasElement, key: string, fallback = ""): string {
  const value = element[key];
  return typeof value === "string" ? value : fallback;
}

function kind(element: CanvasElement): string {
  return str(element, "type");
}

function opacityOf(element: CanvasElement): number {
  const value = element.opacity;
  return typeof value === "number" && Number.isFinite(value) ? value : 1;
}

function fontFamily(element: CanvasElement): FontFamily {
  const value = str(element, "fontFamily", "sans");
  return (FONT_FAMILIES as readonly string[]).includes(value)
    ? (value as FontFamily)
    : "sans";
}

function fontSize(element: CanvasElement): number {
  const size = num(element, "fontSize");
  return size > 0 ? size : 20;
}

/** Points of a line, arrow or freehand stroke, in board coordinates. */
export function elementPoints(element: CanvasElement): [number, number][] {
  const x = num(element, "x");
  const y = num(element, "y");
  const points = element.points;
  if (!Array.isArray(points)) return [];
  return points.map((p) => {
    const point = (
      typeof p === "object" && p !== null ? p : {}
    ) as CanvasElement;
    return [x + num(point, "x"), y + num(point, "y")];
  });
}

function isLinear(element: CanvasElement): boolean {
  const type = kind(element);
  return type === "line" || type === "arrow" || type === "freehand";
}

/** Rounds to 1/1000 so path data stays short and never uses exponents. */
function n(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

// Bounds -----------------------------------------------------------------

/** The element's axis-aligned box, rotation included. */
export function elementBounds(element: CanvasElement): Bounds {
  let base: Bounds;
  if (isLinear(element)) {
    const pts = elementPoints(element);
    if (pts.length === 0) {
      return {
        x: num(element, "x"),
        y: num(element, "y"),
        width: 1,
        height: 1,
      };
    }
    const pad = num(element, "strokeWidth") / 2;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    base = {
      x: minX - pad,
      y: minY - pad,
      width: Math.max(Math.max(...xs) - minX + pad * 2, 1),
      height: Math.max(Math.max(...ys) - minY + pad * 2, 1),
    };
    return base;
  }
  base = {
    x: num(element, "x"),
    y: num(element, "y"),
    width: Math.max(num(element, "width"), 1),
    height: Math.max(num(element, "height"), 1),
  };
  const rotation = num(element, "rotation");
  if (rotation === 0) return base;
  const cx = base.x + base.width / 2;
  const cy = base.y + base.height / 2;
  const sin = Math.sin(rotation);
  const cos = Math.cos(rotation);
  const corners = [
    [base.x, base.y],
    [base.x + base.width, base.y],
    [base.x + base.width, base.y + base.height],
    [base.x, base.y + base.height],
  ].map(([x, y]) => {
    const dx = x! - cx;
    const dy = y! - cy;
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos] as const;
  });
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}

/** The box around every element, or null for an empty board. */
export function boardBounds(elements: CanvasElement[]): Bounds | null {
  let box: { minX: number; minY: number; maxX: number; maxY: number } | null =
    null;
  for (const element of elements) {
    const b = elementBounds(element);
    // Frame names sit above the frame.
    const top = kind(element) === "frame" ? b.y - 24 : b.y;
    if (!box) {
      box = { minX: b.x, minY: top, maxX: b.x + b.width, maxY: b.y + b.height };
    } else {
      box.minX = Math.min(box.minX, b.x);
      box.minY = Math.min(box.minY, top);
      box.maxX = Math.max(box.maxX, b.x + b.width);
      box.maxY = Math.max(box.maxY, b.y + b.height);
    }
  }
  return box
    ? {
        x: box.minX,
        y: box.minY,
        width: box.maxX - box.minX,
        height: box.maxY - box.minY,
      }
    : null;
}

// Paint ------------------------------------------------------------------

interface Paints {
  color: (value: string) => string;
}

function rotationOf(element: CanvasElement): Rotation | null {
  const angle = num(element, "rotation");
  if (angle === 0) return null;
  return {
    angle,
    cx: num(element, "x") + num(element, "width") / 2,
    cy: num(element, "y") + num(element, "height") / 2,
  };
}

function hasFill(element: CanvasElement): boolean {
  return (
    str(element, "fillStyle") !== "none" &&
    str(element, "backgroundColor", "transparent") !== "transparent"
  );
}

function fillOf(element: CanvasElement, paints: Paints): Fill | null {
  if (!hasFill(element)) return null;
  const color = paints.color(str(element, "backgroundColor"));
  const style = str(element, "fillStyle");
  if (style === "hachure" || style === "cross-hatch") {
    return {
      kind: "hatch",
      color,
      cross: style === "cross-hatch",
      width: Math.max(num(element, "strokeWidth") * 0.45, 1),
    };
  }
  return { kind: "solid", color };
}

function dashOf(element: CanvasElement): number[] | null {
  const width = num(element, "strokeWidth");
  switch (str(element, "strokeStyle")) {
    case "dashed":
      return [width * 5, width * 3.5];
    case "dotted":
      return [0.1, width * 2.4];
    default:
      return null;
  }
}

function strokeOf(element: CanvasElement, paints: Paints): Stroke | null {
  const width = num(element, "strokeWidth");
  const color = str(element, "strokeColor", "transparent");
  if (width <= 0 || color === "transparent") return null;
  return { color: paints.color(color), width, dash: dashOf(element) };
}

// Geometry ---------------------------------------------------------------

/** The canvas's `cornerRadius` for shapes. */
export function cornerRadius(
  width: number,
  height: number,
  roundness: string,
): number {
  if (roundness === "sharp") return 0;
  const [scale, cap] = roundness === "soft" ? [0.22, 20] : [0.12, 12];
  return Math.min(Math.min(Math.abs(width), Math.abs(height)) * scale, cap);
}

/** Frames, notes and embeds use fixed radii. */
function panelRadius(element: CanvasElement): number {
  switch (str(element, "roundness", "round")) {
    case "sharp":
      return 0;
    case "soft":
      return 16;
    default:
      return 10;
  }
}

/** SVG path data for a rectangle with corners of `radius`, as SVG's `rx`. */
export function rectPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): string {
  const w = Math.max(width, 0);
  const h = Math.max(height, 0);
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (r === 0) {
    return `M${n(x)} ${n(y)} H${n(x + w)} V${n(y + h)} H${n(x)} Z`;
  }
  const arc = `A${n(r)} ${n(r)} 0 0 1`;
  return [
    `M${n(x + r)} ${n(y)}`,
    `H${n(x + w - r)}`,
    `${arc} ${n(x + w)} ${n(y + r)}`,
    `V${n(y + h - r)}`,
    `${arc} ${n(x + w - r)} ${n(y + h)}`,
    `H${n(x + r)}`,
    `${arc} ${n(x)} ${n(y + h - r)}`,
    `V${n(y + r)}`,
    `${arc} ${n(x + r)} ${n(y)}`,
    "Z",
  ].join(" ");
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  const arc = `A${n(rx)} ${n(ry)} 0 1 0`;
  return `M${n(cx - rx)} ${n(cy)} ${arc} ${n(cx + rx)} ${n(cy)} ${arc} ${n(cx - rx)} ${n(cy)} Z`;
}

function polygonPath(points: readonly (readonly [number, number])[]): string {
  return (
    points
      .map(([x, y], i) => `${i === 0 ? "M" : "L"}${n(x)} ${n(y)}`)
      .join(" ") + " Z"
  );
}

/** An ellipse's arc in radians, or null for a whole ellipse. */
function ellipseArc(element: CanvasElement): [number, number] | null {
  const sweep = element.sweepAngle;
  if (typeof sweep !== "number" || !Number.isFinite(sweep) || sweep >= 360) {
    return null;
  }
  const start = (num(element, "startAngle") * Math.PI) / 180;
  return [start, start + (Math.max(sweep, 1) * Math.PI) / 180];
}

function ellipseWedge(
  element: CanvasElement,
  start: number,
  end: number,
): [number, number][] {
  const x = num(element, "x");
  const y = num(element, "y");
  const w = num(element, "width");
  const h = num(element, "height");
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.abs(w / 2);
  const ry = Math.abs(h / 2);
  const count = Math.max(
    4,
    Math.ceil((Math.abs(end - start) / (Math.PI * 2)) * 96),
  );
  const points: [number, number][] = [[cx, cy]];
  for (let i = 0; i <= count; i += 1) {
    const angle = start + ((end - start) * i) / count;
    points.push([cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry]);
  }
  return points;
}

const toOutline = (points: [number, number][]): OutlinePoint[] =>
  points.map(([x, y]) => ({ x, y }));

/** The pen passes of a rough shape, or null when it draws clean. */
function roughPasses(element: CanvasElement): OutlinePoint[][] | null {
  const roughness = num(element, "roughness");
  if (roughness <= 0) return null;
  const x = num(element, "x");
  const y = num(element, "y");
  const w = num(element, "width");
  const h = num(element, "height");
  let outline: OutlinePoint[];
  switch (kind(element)) {
    case "rectangle":
      outline = roundedRectOutline(
        x,
        y,
        w,
        h,
        cornerRadius(w, h, str(element, "roundness", "round")),
      );
      break;
    case "ellipse": {
      const arc = ellipseArc(element);
      outline = arc
        ? polygonOutline(toOutline(ellipseWedge(element, arc[0], arc[1])))
        : ellipseOutline(
            x + w / 2,
            y + h / 2,
            Math.max(w / 2, 0.5),
            Math.max(h / 2, 0.5),
          );
      break;
    }
    case "diamond":
      outline = polygonOutline([
        { x: x + w / 2, y },
        { x: x + w, y: y + h / 2 },
        { x: x + w / 2, y: y + h },
        { x, y: y + h / 2 },
      ]);
      break;
    default:
      return null;
  }
  return roughen(
    outline,
    num(element, "seed"),
    roughAmplitude(roughness, w, h),
  );
}

/** The editor's `elbowCornerRadius`. */
function elbowRadius(element: CanvasElement): number {
  const width = num(element, "strokeWidth");
  switch (str(element, "roundness", "round")) {
    case "sharp":
      return 0;
    case "soft":
      return Math.max(width * 14, 36);
    default:
      return Math.max(width * 9, 22);
  }
}

/** `elbowPathD`: an orthogonal polyline with quadratic corners. */
export function elbowPath(pts: [number, number][], radius: number): string {
  if (pts.length === 0) return "";
  const [sx, sy] = pts[0]!;
  let d = `M ${n(sx)} ${n(sy)}`;
  if (pts.length === 1) return `${d} L ${n(sx + 0.1)} ${n(sy)}`;
  if (pts.length === 2 || radius <= 0) {
    for (const [x, y] of pts.slice(1)) d += ` L ${n(x)} ${n(y)}`;
    return d;
  }
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1]!;
    const curr = pts[i]!;
    const next = pts[i + 1]!;
    const inLen = Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
    const outLen = Math.hypot(next[0] - curr[0], next[1] - curr[1]);
    const r = Math.min(radius, inLen / 2, outLen / 2);
    if (r <= 0.5) {
      d += ` L ${n(curr[0])} ${n(curr[1])}`;
      continue;
    }
    d +=
      ` L ${n(curr[0] - ((curr[0] - prev[0]) / inLen) * r)} ${n(curr[1] - ((curr[1] - prev[1]) / inLen) * r)}` +
      ` Q ${n(curr[0])} ${n(curr[1])} ${n(curr[0] + ((next[0] - curr[0]) / outLen) * r)} ${n(curr[1] + ((next[1] - curr[1]) / outLen) * r)}`;
  }
  const [ex, ey] = pts[pts.length - 1]!;
  return `${d} L ${n(ex)} ${n(ey)}`;
}

/** `strokeSmoothPolyline`: quadratic curves through the midpoints. */
export function smoothPath(pts: [number, number][]): string {
  if (pts.length === 0) return "";
  const [sx, sy] = pts[0]!;
  let d = `M ${n(sx)} ${n(sy)}`;
  if (pts.length === 1) return `${d} L ${n(sx + 0.1)} ${n(sy)}`;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const [x, y] = pts[i]!;
    const [nx, ny] = pts[i + 1]!;
    d += ` Q ${n(x)} ${n(y)} ${n((x + nx) / 2)} ${n((y + ny) / 2)}`;
  }
  const [ex, ey] = pts[pts.length - 1]!;
  return `${d} L ${n(ex)} ${n(ey)}`;
}

function sharpPath(pts: [number, number][]): string {
  return pts
    .map(([x, y], i) => `${i === 0 ? "M" : "L"} ${n(x)} ${n(y)}`)
    .join(" ");
}

function arrowType(element: CanvasElement): string {
  const type = element.arrowType;
  if (typeof type === "string") return type;
  return element.routing === "elbow" ? "elbow" : "round";
}

// Text -------------------------------------------------------------------

/** `paragraph.split(/(\s+)/)`: words and the whitespace runs between them. */
function splitKeepingWhitespace(text: string): string[] {
  return text.split(/(\s+)/).filter((token) => token.length > 0);
}

/** Greedy word wrap, the editor's `wrapText`. */
export function wrapText(
  text: string,
  maxWidth: number | null,
  measure: (line: string) => number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (maxWidth === null || maxWidth <= 0) {
      lines.push(paragraph);
      continue;
    }
    if (paragraph.length === 0) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const token of splitKeepingWhitespace(paragraph)) {
      const next = line + token;
      if (line.length > 0 && measure(next) > maxWidth) {
        lines.push(line.trimEnd());
        line = token.trimStart();
      } else {
        line = next;
      }
    }
    lines.push(line.trimEnd());
  }
  return lines.length > 0 ? lines : [""];
}

/** The editor's `getBoundTextMaxWidth`. */
function labelMaxWidth(container: CanvasElement): number {
  const width = num(container, "width");
  switch (kind(container)) {
    case "arrow":
      return ARROW_LABEL_MAX_WIDTH;
    case "svg":
      return Math.max(Math.round(width * 2.5), 160);
    case "ellipse":
      return Math.max(
        Math.round((width / 2) * Math.SQRT2) - LABEL_PADDING * 2,
        24,
      );
    case "diamond":
      return Math.max(Math.round(width / 2) - LABEL_PADDING * 2, 24);
    default:
      return Math.max(width - LABEL_PADDING * 2, 24);
  }
}

/**
 * Where text wraps. A stored width is the widest line's measured width, so
 * wrapping exactly there would break lines on rounding: allow a pixel more.
 * Bound text wraps at its container's label width.
 */
function wrapWidth(
  element: CanvasElement,
  byId: Map<string, CanvasElement>,
): number | null {
  const width = num(element, "width");
  const containerId = element.containerId;
  if (typeof containerId === "string") {
    const container = byId.get(containerId);
    const room = container ? labelMaxWidth(container) : 0;
    const wrap = Math.max(room, width + 1);
    return wrap > 1 ? wrap : null;
  }
  const fixed = element.autoResize === false;
  return fixed && width > 0 ? width + 1 : null;
}

// The scene --------------------------------------------------------------

export interface SceneOptions {
  dark: boolean;
  measure: Measure;
}

/** Everything to draw for `elements`, back to front. */
export function buildScene(
  elements: CanvasElement[],
  { dark, measure }: SceneOptions,
): Drawable[] {
  const paints: Paints = { color: (value) => themedColor(value, dark) };
  const byId = new Map<string, CanvasElement>();
  for (const element of elements) {
    if (typeof element.id === "string") byId.set(element.id, element);
  }
  const ordered = [...elements].sort(
    (a, b) => num(a, "zIndex") - num(b, "zIndex"),
  );
  const out: Drawable[] = [];
  for (const element of ordered) {
    const clip = clipOf(element, byId);
    for (const drawable of elementDrawables(element, paints, byId, measure)) {
      out.push(clip ? { ...drawable, clip } : drawable);
    }
  }
  return out;
}

/** The frame that clips `element`, the editor's `clippingFrame`. */
function clipOf(
  element: CanvasElement,
  byId: Map<string, CanvasElement>,
): Clip | null {
  const frame = clippingFrame(element, byId, 0);
  if (!frame) return null;
  return {
    d: rectPath(
      num(frame, "x"),
      num(frame, "y"),
      num(frame, "width"),
      num(frame, "height"),
      panelRadius(frame),
    ),
    rotation: rotationOf(frame),
  };
}

function clippingFrame(
  element: CanvasElement,
  byId: Map<string, CanvasElement>,
  depth: number,
): CanvasElement | null {
  if (kind(element) === "frame" || depth > 4) return null;
  const containerId = element.containerId;
  if (typeof containerId === "string") {
    const container = byId.get(containerId);
    if (container && kind(container) === "arrow") {
      return clippingFrame(container, byId, depth + 1);
    }
  }
  const frameId = element.frameId;
  if (typeof frameId !== "string") return null;
  const frame = byId.get(frameId);
  if (!frame || kind(frame) !== "frame") return null;
  if (kind(element) === "arrow") {
    // A connector to something outside the frame stays whole.
    for (const key of ["startBinding", "endBinding"]) {
      const binding = element[key];
      if (typeof binding !== "object" || binding === null) continue;
      const targetId = (binding as CanvasElement).elementId;
      if (typeof targetId !== "string") continue;
      const target = byId.get(targetId);
      if (target && target.frameId !== frame.id) return null;
    }
  }
  return frame;
}

function base(element: CanvasElement): Common {
  return {
    opacity: opacityOf(element),
    rotation: rotationOf(element),
    clip: null,
  };
}

function shape(
  element: CanvasElement,
  d: string,
  paints: Paints,
): PathDrawable {
  return {
    ...base(element),
    kind: "path",
    d,
    fill: fillOf(element, paints),
    stroke: strokeOf(element, paints),
  };
}

function elementDrawables(
  element: CanvasElement,
  paints: Paints,
  byId: Map<string, CanvasElement>,
  measure: Measure,
): Drawable[] {
  const x = num(element, "x");
  const y = num(element, "y");
  const w = num(element, "width");
  const h = num(element, "height");

  const passes = roughPasses(element);
  if (passes) {
    // A marker going round twice: the first pass is filled.
    return passes.map((pass, i) => ({
      ...shape(element, outlinePathData(pass), paints),
      fill: i === 0 ? fillOf(element, paints) : null,
    }));
  }

  switch (kind(element)) {
    case "rectangle":
      return [
        shape(
          element,
          rectPath(
            x,
            y,
            w,
            h,
            cornerRadius(w, h, str(element, "roundness", "round")),
          ),
          paints,
        ),
      ];
    case "ellipse": {
      const arc = ellipseArc(element);
      const d = arc
        ? polygonPath(ellipseWedge(element, arc[0], arc[1]))
        : ellipsePath(
            x + w / 2,
            y + h / 2,
            Math.max(w / 2, 0.5),
            Math.max(h / 2, 0.5),
          );
      return [shape(element, d, paints)];
    }
    case "diamond":
      return [
        shape(
          element,
          polygonPath([
            [x + w / 2, y],
            [x + w, y + h / 2],
            [x + w / 2, y + h],
            [x, y + h / 2],
          ]),
          paints,
        ),
      ];
    case "line":
    case "arrow":
      return linear(element, paints);
    case "freehand":
      return freehand(element, paints);
    case "text":
      return textElement(element, paints, byId, measure);
    case "note":
      return note(element, paints, measure);
    case "frame":
      return [
        shape(element, rectPath(x, y, w, h, panelRadius(element)), paints),
        label(element, str(element, "name"), {
          x,
          y: y - 6 - FRAME_LABEL_SIZE * 0.2,
          size: FRAME_LABEL_SIZE,
          color: paints.color(str(element, "strokeColor", "#1c1917")),
        }),
      ];
    case "embed":
      return [
        shape(element, rectPath(x, y, w, h, panelRadius(element)), paints),
        {
          ...label(element, str(element, "url") || "Web embed", {
            x: x + 8,
            y: y + 18,
            size: 12,
            color: paints.color(str(element, "strokeColor", "#1c1917")),
          }),
          opacity: 1,
        },
      ];
    case "image": {
      const assetId = str(element, "assetId");
      return [
        {
          ...base(element),
          kind: "image",
          assetId,
          x,
          y,
          width: Math.max(w, 0),
          height: Math.max(h, 0),
          placeholder: paints.color(IMAGE_PLACEHOLDER),
        },
      ];
    }
    case "svg":
      return [
        {
          ...base(element),
          kind: "svg",
          markup: svgMarkup(element, paints),
          x,
          y,
          width: Math.max(w, 0),
          height: Math.max(h, 0),
        },
      ];
    default:
      return [];
  }
}

/** One line of sans text at a baseline, for frame names and embed URLs. */
function label(
  element: CanvasElement,
  text: string,
  at: { x: number; y: number; size: number; color: string },
): TextDrawable {
  return {
    ...base(element),
    kind: "text",
    lines: [text],
    font: { family: "sans", bold: false, size: at.size },
    italic: false,
    underline: false,
    color: at.color,
    lineHeight: LINE_HEIGHT,
    x: at.x,
    align: "left",
    y: at.y,
    yIs: "baseline",
  };
}

/**
 * Icons that follow the stroke colour resolve `currentColor` from a `color`
 * on their root, the editor's `svgMarkup`. Skia's SVG module does not read
 * `currentColor` reliably, so it is replaced outright.
 */
function svgMarkup(element: CanvasElement, paints: Paints): string {
  const svg = str(element, "svg");
  const icon = element.icon;
  const followsStroke =
    typeof icon === "object" &&
    icon !== null &&
    (icon as CanvasElement).color === "stroke";
  if (!followsStroke) return svg;
  const color = paints.color(str(element, "strokeColor", "#1c1917"));
  return svg.replace(/currentColor/g, color);
}

function arrowhead(
  element: CanvasElement,
  from: [number, number],
  to: [number, number],
  type: string,
  paints: Paints,
): PathDrawable {
  const width = num(element, "strokeWidth");
  const size = Math.max(width * 4, 10);
  const color = paints.color(str(element, "strokeColor", "#1c1917"));
  const common = { ...base(element), rotation: null };
  if (type === "dot") {
    const r = Math.max(size / 3, 2);
    return {
      ...common,
      kind: "path",
      d: ellipsePath(to[0], to[1], r, r),
      fill: { kind: "solid", color },
      stroke: null,
    };
  }
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const spread = Math.PI / 7;
  const a: [number, number] = [
    to[0] - size * Math.cos(angle - spread),
    to[1] - size * Math.sin(angle - spread),
  ];
  const b: [number, number] = [
    to[0] - size * Math.cos(angle + spread),
    to[1] - size * Math.sin(angle + spread),
  ];
  if (type === "triangle") {
    return {
      ...common,
      kind: "path",
      d: polygonPath([to, a, b]),
      fill: { kind: "solid", color },
      stroke: { color, width, dash: null },
    };
  }
  return {
    ...common,
    kind: "path",
    d: `M ${n(to[0])} ${n(to[1])} L ${n(a[0])} ${n(a[1])} M ${n(to[0])} ${n(to[1])} L ${n(b[0])} ${n(b[1])}`,
    fill: null,
    stroke: { color, width, dash: null },
  };
}

function linear(element: CanvasElement, paints: Paints): Drawable[] {
  const pts = elementPoints(element);
  const isArrow = kind(element) === "arrow";
  const type = isArrow ? arrowType(element) : "round";
  const d =
    type === "elbow"
      ? elbowPath(pts, elbowRadius(element))
      : type === "sharp"
        ? sharpPath(pts)
        : smoothPath(pts);
  const out: Drawable[] = [
    {
      ...base(element),
      kind: "path",
      d,
      fill: null,
      stroke: strokeOf(element, paints),
    },
  ];
  if (isArrow && pts.length >= 2) {
    const end = str(element, "endArrowhead", "arrow");
    if (end !== "none") {
      out.push(
        arrowhead(
          element,
          pts[pts.length - 2]!,
          pts[pts.length - 1]!,
          end,
          paints,
        ),
      );
    }
    const start = str(element, "startArrowhead", "none");
    if (start !== "none") {
      out.push(arrowhead(element, pts[1]!, pts[0]!, start, paints));
    }
  }
  return out;
}

/** Whether a stroke ends where it starts, the editor's `isClosedStroke`. */
function isClosedStroke(pts: [number, number][]): boolean {
  if (pts.length < 4) return false;
  const [fx, fy] = pts[0]!;
  const [lx, ly] = pts[pts.length - 1]!;
  return Math.hypot(lx - fx, ly - fy) <= 0.5;
}

function freehand(element: CanvasElement, paints: Paints): Drawable[] {
  const pts = elementPoints(element);
  const outline: PathDrawable = {
    ...base(element),
    kind: "path",
    d: sharpPath(pts),
    fill: null,
    stroke: strokeOf(element, paints),
  };
  if (pts.length < 3 || !hasFill(element)) return [outline];
  // Bucket-fill regions are fill only; a closed stroke keeps its outline;
  // an open pencil stroke stays open even with a fill colour.
  const region =
    typeof element.fillParentId === "string" ||
    (typeof element.fillClip === "object" && element.fillClip !== null);
  if (!region && !isClosedStroke(pts)) return [outline];
  const polygon: PathDrawable = {
    ...base(element),
    kind: "path",
    d: polygonPath(pts),
    fill: fillOf(element, paints),
    stroke: null,
  };
  return region ? [polygon] : [polygon, outline];
}

function textElement(
  element: CanvasElement,
  paints: Paints,
  byId: Map<string, CanvasElement>,
  measure: Measure,
): Drawable[] {
  const font: FontSpec = {
    family: fontFamily(element),
    bold: str(element, "fontWeight") === "bold",
    size: fontSize(element),
  };
  const lines = wrapText(
    str(element, "text"),
    wrapWidth(element, byId),
    (line) => measure(line, font),
  );
  const x = num(element, "x");
  const y = num(element, "y");
  const width = num(element, "width");
  const align = str(element, "textAlign");
  const out: Drawable[] = [];
  if (hasFill(element)) {
    // A label with a background (connector labels have one) hides the
    // line behind it.
    out.push({
      ...base(element),
      kind: "path",
      d: rectPath(
        x - TEXT_BACKGROUND_PADDING,
        y - TEXT_BACKGROUND_PADDING / 2,
        width + TEXT_BACKGROUND_PADDING * 2,
        num(element, "height") + TEXT_BACKGROUND_PADDING,
        3,
      ),
      fill: fillOf(element, paints),
      stroke: null,
    });
  }
  // A stretched free-text box stores the gap above its letters.
  const top =
    typeof element.containerId === "string"
      ? y
      : y + Math.max(num(element, "textOffsetY"), 0);
  out.push({
    ...base(element),
    kind: "text",
    lines,
    font,
    italic: str(element, "fontStyle") === "italic",
    underline: str(element, "textDecoration") === "underline",
    color: paints.color(str(element, "strokeColor", "#1c1917")),
    lineHeight: LINE_HEIGHT,
    x: align === "center" ? x + width / 2 : align === "right" ? x + width : x,
    align: align === "center" || align === "right" ? align : "left",
    y: top,
    yIs: "top",
  });
  return out;
}

function note(
  element: CanvasElement,
  paints: Paints,
  measure: Measure,
): Drawable[] {
  const x = num(element, "x");
  const y = num(element, "y");
  const w = num(element, "width");
  const h = num(element, "height");
  const font: FontSpec = {
    family: fontFamily(element),
    bold: str(element, "fontWeight") === "bold",
    size: fontSize(element),
  };
  const ink = paints.color(NOTE_INK);
  const rotation = rotationOf(element);
  const out: Drawable[] = [
    shape(element, rectPath(x, y, w, h, panelRadius(element)), paints),
    {
      kind: "text",
      opacity: 1,
      rotation,
      clip: null,
      lines: wrapText(
        str(element, "text"),
        Math.max(w - NOTE_PADDING * 2, 8),
        (line) => measure(line, font),
      ),
      font,
      italic: str(element, "fontStyle") === "italic",
      underline: str(element, "textDecoration") === "underline",
      color: ink,
      lineHeight: NOTE_LINE_HEIGHT,
      x: x + NOTE_PADDING,
      align: "left",
      y: y + NOTE_PADDING,
      yIs: "top",
    },
  ];
  const date = element.createdAt;
  if (typeof date === "string" && date.length > 0) {
    out.push({
      ...label(element, date, {
        x: x + w - NOTE_PADDING,
        y: y + h - 10,
        size: NOTE_DATE_SIZE,
        color: ink,
      }),
      opacity: 0.55,
      align: "right",
    });
  }
  return out;
}
