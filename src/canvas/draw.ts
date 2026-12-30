import {
  ClipOp,
  FilterMode,
  PaintStyle,
  type SkCanvas,
  type SkImage,
  type SkPaint,
  type SkPath,
  type SkPicture,
  type SkShader,
  Skia,
  type SkSVG,
  StrokeCap,
  StrokeJoin,
  TileMode,
} from "@shopify/react-native-skia";

import type { FontCache } from "./fonts";
import { fitSvg } from "./svg";
import type {
  Bounds,
  Drawable,
  Fill,
  Rotation,
  Stroke,
  TextDrawable,
} from "./scene";

/** What the scene needs that loads separately: decoded board images. */
export type ImageLookup = (assetId: string) => SkImage | null;

const HATCH = "M-2 2 5 9 M2 -2 9 5";
const CROSS_HATCH = " M-2 5 5 -2 M2 9 9 2";
const HATCH_TILE = 7;

/** Caches parsed paths, SVG icons and hatch shaders across recordings. */
export class DrawCache {
  private paths = new Map<string, SkPath | null>();
  private svgs = new Map<string, SkSVG | null>();
  private shaders = new Map<string, SkShader>();

  path(d: string): SkPath | null {
    if (!this.paths.has(d)) this.paths.set(d, Skia.Path.MakeFromSVGString(d));
    return this.paths.get(d) ?? null;
  }

  svg(markup: string): SkSVG | null {
    if (!this.svgs.has(markup)) {
      let svg: SkSVG | null = null;
      try {
        svg = Skia.SVG.MakeFromString(fitSvg(markup));
      } catch {
        svg = null;
      }
      this.svgs.set(markup, svg);
    }
    return this.svgs.get(markup) ?? null;
  }

  /** The 7px diagonal-line tile of a hachure fill, repeated. */
  hatch(fill: Extract<Fill, { kind: "hatch" }>): SkShader {
    const key = `${fill.color}|${fill.width}|${fill.cross}`;
    let shader = this.shaders.get(key);
    if (!shader) {
      const recorder = Skia.PictureRecorder();
      const canvas = recorder.beginRecording(
        Skia.XYWHRect(0, 0, HATCH_TILE, HATCH_TILE),
      );
      const paint = strokePaint(fill.color, fill.width, null);
      const path = Skia.Path.MakeFromSVGString(
        fill.cross ? HATCH + CROSS_HATCH : HATCH,
      );
      if (path) canvas.drawPath(path, paint);
      shader = recorder
        .finishRecordingAsPicture()
        .makeShader(
          TileMode.Repeat,
          TileMode.Repeat,
          FilterMode.Linear,
          undefined,
          Skia.XYWHRect(0, 0, HATCH_TILE, HATCH_TILE),
        );
      this.shaders.set(key, shader);
    }
    return shader;
  }
}

function strokePaint(
  color: string,
  width: number,
  dash: number[] | null,
): SkPaint {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setStyle(PaintStyle.Stroke);
  paint.setColor(Skia.Color(color));
  paint.setStrokeWidth(width);
  paint.setStrokeCap(StrokeCap.Round);
  paint.setStrokeJoin(StrokeJoin.Round);
  if (dash && dash.length >= 2) {
    paint.setPathEffect(Skia.PathEffect.MakeDash(dash, 0));
  }
  return paint;
}

function fillPaint(fill: Fill, cache: DrawCache): SkPaint {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setStyle(PaintStyle.Fill);
  if (fill.kind === "solid") {
    paint.setColor(Skia.Color(fill.color));
  } else {
    paint.setShader(cache.hatch(fill));
  }
  return paint;
}

function strokeOf(stroke: Stroke): SkPaint {
  return strokePaint(stroke.color, stroke.width, stroke.dash);
}

const degrees = (radians: number) => (radians * 180) / Math.PI;

function rotate(canvas: SkCanvas, rotation: Rotation | null): void {
  if (rotation)
    canvas.rotate(degrees(rotation.angle), rotation.cx, rotation.cy);
}

function drawText(
  canvas: SkCanvas,
  item: TextDrawable,
  fonts: FontCache,
): void {
  const font = fonts.font(item.font, item.italic);
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(item.color));
  const { size } = item.font;
  const step = size * item.lineHeight;
  const first =
    item.yIs === "baseline"
      ? item.y
      : item.y +
        (size * (item.lineHeight - 1)) / 2 +
        size * fonts.ascent(item.font.family);
  item.lines.forEach((line, i) => {
    if (line.length === 0) return;
    const width = fonts.measure(line, item.font);
    const x =
      item.align === "center"
        ? item.x - width / 2
        : item.align === "right"
          ? item.x - width
          : item.x;
    const baseline = first + i * step;
    canvas.drawText(line, x, baseline, paint, font);
    if (item.underline) {
      const underline = strokePaint(item.color, Math.max(size / 16, 1), null);
      underline.setStrokeCap(StrokeCap.Butt);
      const y = baseline + size * 0.12;
      canvas.drawLine(x, y, x + width, y, underline);
    }
  });
}

function drawOne(
  canvas: SkCanvas,
  item: Drawable,
  fonts: FontCache,
  images: ImageLookup,
  cache: DrawCache,
): void {
  switch (item.kind) {
    case "path": {
      const path = cache.path(item.d);
      if (!path) return;
      if (item.fill) canvas.drawPath(path, fillPaint(item.fill, cache));
      if (item.stroke) canvas.drawPath(path, strokeOf(item.stroke));
      return;
    }
    case "text":
      drawText(canvas, item, fonts);
      return;
    case "image": {
      const image = images(item.assetId);
      const dest = Skia.XYWHRect(item.x, item.y, item.width, item.height);
      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      if (image) {
        canvas.drawImageRect(
          image,
          Skia.XYWHRect(0, 0, image.width(), image.height()),
          dest,
          paint,
        );
      } else {
        paint.setColor(Skia.Color(item.placeholder));
        canvas.drawRect(dest, paint);
      }
      return;
    }
    case "svg": {
      const svg = cache.svg(item.markup);
      if (!svg || item.width <= 0 || item.height <= 0) return;
      canvas.save();
      canvas.translate(item.x, item.y);
      canvas.drawSvg(svg, item.width, item.height);
      canvas.restore();
      return;
    }
  }
}

/** Records the scene as a picture in board coordinates. */
export function recordScene(
  scene: Drawable[],
  bounds: Bounds,
  fonts: FontCache,
  images: ImageLookup,
  cache: DrawCache,
): SkPicture {
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(
    Skia.XYWHRect(bounds.x, bounds.y, bounds.width, bounds.height),
  );
  for (const item of scene) {
    const saved = canvas.save();
    if (item.clip) {
      const clip = cache.path(item.clip.d);
      if (clip) {
        rotate(canvas, item.clip.rotation);
        canvas.clipPath(clip, ClipOp.Intersect, true);
        if (item.clip.rotation) {
          const { angle, cx, cy } = item.clip.rotation;
          canvas.rotate(-degrees(angle), cx, cy);
        }
      }
    }
    if (item.opacity < 1) {
      const layer = Skia.Paint();
      layer.setAlphaf(Math.max(item.opacity, 0));
      canvas.saveLayer(layer);
    }
    rotate(canvas, item.rotation);
    drawOne(canvas, item, fonts, images, cache);
    canvas.restoreToCount(saved);
  }
  return recorder.finishRecordingAsPicture();
}
