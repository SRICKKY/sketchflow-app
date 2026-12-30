import type { Bounds } from "./scene";

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 8;
/** Zoom to fit never enlarges a small board past this. */
const MAX_FIT_ZOOM = 2;
const FIT_PADDING = 32;
export const BUTTON_ZOOM_STEP = 1.5;

export interface View2D {
  scale: number;
  x: number;
  y: number;
}

/** The view that shows all of `bounds` centred in a `width` x `height` area. */
export function fitView(
  bounds: Bounds | null,
  width: number,
  height: number,
): View2D {
  if (!bounds || width <= 0 || height <= 0) return { scale: 1, x: 0, y: 0 };
  const scale = Math.min(
    Math.max((width - FIT_PADDING * 2) / Math.max(bounds.width, 1), MIN_ZOOM),
    Math.max((height - FIT_PADDING * 2) / Math.max(bounds.height, 1), MIN_ZOOM),
    MAX_FIT_ZOOM,
  );
  return {
    scale,
    x: width / 2 - (bounds.x + bounds.width / 2) * scale,
    y: height / 2 - (bounds.y + bounds.height / 2) * scale,
  };
}
