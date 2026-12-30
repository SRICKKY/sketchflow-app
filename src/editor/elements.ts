/**
 * New elements, made the way the web editor makes them
 * (`sketchflow-ui/src/features/canvas/engine/createElement.ts` and
 * `DEFAULT_STYLE` in `src/types/element.ts`), so a shape drawn on a phone is
 * the same as one drawn on the web. The backend's `editor/schema.rs` checks
 * every field.
 */

import type { CanvasElement, FontFamily } from "@/canvas/scene";

const ID_ALPHABET =
  "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";

/** A random id like nanoid's, `size` URL-safe characters. */
export function randomId(size = 12): string {
  let id = "";
  for (let i = 0; i < size; i += 1) {
    id += ID_ALPHABET[Math.floor(Math.random() * 64)];
  }
  return id;
}

export type FillStyle = "solid" | "hachure" | "cross-hatch" | "none";
export type StrokeStyle = "solid" | "dashed" | "dotted";
export type Roundness = "sharp" | "round" | "soft";
export type ArrowType = "sharp" | "round" | "elbow";
export type TextAlign = "left" | "center" | "right";

/** The style new elements get, and what the style sheet changes. */
export interface DrawStyle {
  strokeColor: string;
  backgroundColor: string;
  strokeWidth: number;
  opacity: number;
  fillStyle: FillStyle;
  strokeStyle: StrokeStyle;
  roundness: Roundness;
  roughness: number;
  fontSize: number;
  fontFamily: FontFamily;
  textAlign: TextAlign;
  arrowType: ArrowType;
}

export const DEFAULT_STROKE_COLOR = "#1e1e1e";
export const TRANSPARENT = "transparent";

export const DEFAULT_STYLE: DrawStyle = {
  strokeColor: DEFAULT_STROKE_COLOR,
  backgroundColor: TRANSPARENT,
  strokeWidth: 2,
  opacity: 1,
  fillStyle: "solid",
  strokeStyle: "solid",
  roundness: "soft",
  roughness: 0,
  fontSize: 20,
  // New text looks hand-drawn (Shantell Sans), as on the web.
  fontFamily: "sketch",
  textAlign: "left",
  arrowType: "elbow",
};

/** The web's quick picks (Open Color): default ink, then shade 9. */
export const STROKE_COLORS = [
  DEFAULT_STROKE_COLOR,
  "#c92a2a",
  "#2b8a3e",
  "#1864ab",
  "#d9480f",
] as const;

/** The web's fill quick picks: none, then Open Color shade 2. */
export const FILL_COLORS = [
  TRANSPARENT,
  "#ffc9c9",
  "#b2f2bb",
  "#a5d8ff",
  "#ffec99",
] as const;

export const STROKE_WIDTHS = [1, 2, 4] as const;
export const FONT_SIZES = [16, 20, 28, 36] as const;

export const NOTE_WIDTH = 220;
export const NOTE_HEIGHT = 180;
export const NOTE_FILL = "#fef08a";
export const NOTE_STROKE = "#ca8a04";

export type ShapeType = "rectangle" | "ellipse" | "diamond";

/** Today's date as notes store it, YYYY-MM-DD. */
export function todayNoteDate(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function base(
  type: string,
  x: number,
  y: number,
  style: DrawStyle,
  zIndex: number,
): CanvasElement {
  return {
    id: randomId(),
    type,
    x,
    y,
    width: 0,
    height: 0,
    rotation: 0,
    strokeColor: style.strokeColor,
    backgroundColor: style.backgroundColor,
    strokeWidth: style.strokeWidth,
    opacity: style.opacity,
    fillStyle: style.fillStyle,
    strokeStyle: style.strokeStyle,
    roundness: style.roundness,
    roughness: style.roughness,
    seed: Math.floor(Math.random() * 2 ** 31),
    groupId: null,
    frameId: null,
    zIndex,
    locked: false,
  };
}

export function createShape(
  type: ShapeType,
  x: number,
  y: number,
  style: DrawStyle,
  zIndex: number,
): CanvasElement {
  return base(type, x, y, style, zIndex);
}

export function createLine(
  x: number,
  y: number,
  style: DrawStyle,
  zIndex: number,
): CanvasElement {
  return {
    ...base("line", x, y, style, zIndex),
    points: [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ],
    startBinding: null,
    endBinding: null,
  };
}

export function createArrow(
  x: number,
  y: number,
  style: DrawStyle,
  zIndex: number,
): CanvasElement {
  return {
    ...base("arrow", x, y, style, zIndex),
    points: [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ],
    startArrowhead: "none",
    endArrowhead: "arrow",
    startBinding: null,
    endBinding: null,
    arrowType: style.arrowType,
    routing: style.arrowType === "elbow" ? "elbow" : "straight",
  };
}

export function createFreehand(
  x: number,
  y: number,
  style: DrawStyle,
  zIndex: number,
): CanvasElement {
  return {
    ...base("freehand", x, y, style, zIndex),
    points: [{ x: 0, y: 0 }],
  };
}

export function createText(
  x: number,
  y: number,
  style: DrawStyle,
  zIndex: number,
  text: string,
): CanvasElement {
  return {
    ...base("text", x, y, style, zIndex),
    text,
    fontSize: style.fontSize,
    fontFamily: style.fontFamily,
    fontWeight: "normal",
    fontStyle: "normal",
    textAlign: style.textAlign,
    verticalAlign: "top",
    width: 120,
    height: style.fontSize * 1.4,
    backgroundColor: TRANSPARENT,
    fillStyle: "none",
    autoResize: true,
  };
}

export function createNote(
  x: number,
  y: number,
  style: DrawStyle,
  zIndex: number,
  text: string,
): CanvasElement {
  return {
    ...base("note", x, y, style, zIndex),
    text,
    width: NOTE_WIDTH,
    height: NOTE_HEIGHT,
    fontSize: 16,
    fontFamily: style.fontFamily,
    fontWeight: "normal",
    fontStyle: "normal",
    textAlign: "left",
    backgroundColor:
      style.backgroundColor === TRANSPARENT ? NOTE_FILL : style.backgroundColor,
    fillStyle: "solid",
    strokeColor:
      style.strokeColor === DEFAULT_STROKE_COLOR
        ? NOTE_STROKE
        : style.strokeColor,
    strokeWidth: 1,
    createdAt: todayNoteDate(),
  };
}

/** A text label bound to a shape or arrow; `layoutBoundText` places it. */
export function createLabel(
  container: CanvasElement,
  style: DrawStyle,
  text: string,
): CanvasElement {
  return {
    ...createText(0, 0, style, 0, text),
    textAlign: "center",
    verticalAlign: "middle",
    containerId: container.id,
    frameId: container.frameId ?? null,
    groupId: container.groupId ?? null,
    zIndex: (typeof container.zIndex === "number" ? container.zIndex : 0) + 0.5,
  };
}
