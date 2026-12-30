/**
 * Turns a board's elements into a few simple shapes for its thumbnail in
 * the board list. Phase 5's renderer draws boards properly; this only has
 * to look like the board at card size.
 */

type BoxShape = {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
  stroke: string | null;
  fill: string | null;
  rotate: number;
};

type PointShape = {
  points: string;
  stroke: string | null;
  fill: string | null;
  rotate: number;
  cx: number;
  cy: number;
};

export type ThumbShape =
  | ({ kind: "rect" } & BoxShape)
  | ({ kind: "ellipse" } & BoxShape)
  | ({ kind: "polygon" } & PointShape)
  | ({ kind: "polyline" } & PointShape);

export type Thumbnail = {
  viewBox: string;
  shapes: ThumbShape[];
};

const MAX_ELEMENTS = 400;
const NOTE_YELLOW = "#fff3bf";
const PLACEHOLDER = "#e9ecef";

type Raw = Record<string, unknown>;

const num = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const color = (value: unknown): string | null =>
  typeof value === "string" && value !== "transparent" && value !== ""
    ? value
    : null;

function points(el: Raw): { x: number; y: number }[] {
  if (!Array.isArray(el.points)) return [];
  const ox = num(el.x);
  const oy = num(el.y);
  return el.points
    .filter(
      (p): p is Raw => typeof p === "object" && p !== null && !Array.isArray(p),
    )
    .map((p) => ({ x: ox + num(p.x), y: oy + num(p.y) }));
}

export function buildThumbnail(elements: Raw[]): Thumbnail | null {
  const visible = elements
    .filter((el) => typeof el.type === "string" && el.isDeleted !== true)
    .sort((a, b) => num(a.zIndex) - num(b.zIndex))
    .slice(0, MAX_ELEMENTS);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };

  const shapes: ThumbShape[] = [];
  for (const el of visible) {
    const type = el.type as string;
    const x = num(el.x);
    const y = num(el.y);
    const width = Math.abs(num(el.width));
    const height = Math.abs(num(el.height));
    const stroke = color(el.strokeColor);
    const fill = el.fillStyle === "none" ? null : color(el.backgroundColor);
    const rotate = (num(el.rotation) * 180) / Math.PI;

    if (type === "line" || type === "arrow" || type === "freehand") {
      const pts = points(el);
      if (pts.length < 2) continue;
      pts.forEach((p) => grow(p.x, p.y));
      shapes.push({
        kind: "polyline",
        points: pts.map((p) => `${p.x},${p.y}`).join(" "),
        stroke,
        fill: null,
        rotate,
        cx: x + width / 2,
        cy: y + height / 2,
      });
      continue;
    }

    if (width === 0 && height === 0) continue;
    grow(x, y);
    grow(x + width, y + height);
    const box = { x, y, width, height, rotate };

    switch (type) {
      case "ellipse":
        shapes.push({ kind: "ellipse", ...box, rx: 0, stroke, fill });
        break;
      case "diamond":
        shapes.push({
          kind: "polygon",
          points: [
            `${x + width / 2},${y}`,
            `${x + width},${y + height / 2}`,
            `${x + width / 2},${y + height}`,
            `${x},${y + height / 2}`,
          ].join(" "),
          stroke,
          fill,
          rotate,
          cx: x + width / 2,
          cy: y + height / 2,
        });
        break;
      case "text": {
        // A few bars in the text's colour stand in for its lines.
        const size = Math.max(num(el.fontSize, 20), 4);
        const lines = Math.max(
          1,
          Math.min(6, Math.round(height / (size * 1.25))),
        );
        const step = height / lines;
        for (let i = 0; i < lines; i += 1) {
          shapes.push({
            kind: "rect",
            x,
            y: y + i * step + step * 0.25,
            width: i === lines - 1 && lines > 1 ? width * 0.6 : width,
            height: step * 0.5,
            rx: step * 0.25,
            stroke: null,
            fill: stroke ?? "#1e1e1e",
            rotate,
          });
        }
        break;
      }
      case "note":
        shapes.push({
          kind: "rect",
          ...box,
          rx: Math.min(width, height) * 0.04,
          stroke: null,
          fill: fill ?? NOTE_YELLOW,
        });
        break;
      case "frame":
        shapes.push({
          kind: "rect",
          ...box,
          rx: 0,
          stroke: "#adb5bd",
          fill: null,
        });
        break;
      case "image":
      case "embed":
      case "svg":
        shapes.push({
          kind: "rect",
          ...box,
          rx: Math.min(width, height) * 0.06,
          stroke: null,
          fill: PLACEHOLDER,
        });
        break;
      default:
        shapes.push({
          kind: "rect",
          ...box,
          rx: el.roundness === "sharp" ? 0 : Math.min(width, height) * 0.08,
          stroke,
          fill,
        });
    }
  }

  if (shapes.length === 0) return null;
  const pad = Math.max(maxX - minX, maxY - minY) * 0.06 + 1;
  return {
    viewBox: `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`,
    shapes,
  };
}

/** Near-black ink is drawn light in dark mode so it stays visible. */
export function adaptInk(value: string | null, dark: boolean): string | null {
  if (!value || !dark) return value;
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (!hex) return value;
  const n = parseInt(hex[1], 16);
  const luminance =
    (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) /
    255;
  return luminance < 0.2 ? "#dee2e6" : value;
}
