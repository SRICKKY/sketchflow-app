// Copied from the web app's src/utils/themeColors.ts; keep them in step.

/**
 * Dark mode colours, worked out at draw time.
 *
 * Boards store, save and sync every colour as it looks in light mode, so
 * people in light and dark mode can edit the same board at once. Only the
 * pixels change: dark mode flips each colour's lightness and keeps its hue.
 */

type Rgba = { r: number; g: number; b: number; a: number };
type Parsed = Rgba & { format: "hex" | "hexAlpha" | "rgb" | "rgba" };

/** Pure black ink turns soft grey, not glaring white. */
const MAX_LIGHTNESS = 0.92;
/** Pure white turns a deep grey, not a black hole. */
const MIN_LIGHTNESS = 0.12;
/** A little less saturation keeps bright colours from glowing on dark paper. */
const SATURATION_SCALE = 0.85;

const PASS_THROUGH = new Set(["", "transparent", "none"]);
const cache = new Map<string, string>();

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function parseChannel(value: string): number {
  const trimmed = value.trim();
  if (trimmed.endsWith("%")) {
    return clamp((parseFloat(trimmed) / 100) * 255, 0, 255);
  }
  return clamp(parseFloat(trimmed), 0, 255);
}

function parseAlpha(value: string | undefined): number {
  if (value === undefined) return 1;
  const trimmed = value.trim();
  const alpha = trimmed.endsWith("%")
    ? parseFloat(trimmed) / 100
    : parseFloat(trimmed);
  return Number.isFinite(alpha) ? clamp(alpha, 0, 1) : 1;
}

function parseColor(color: string): Parsed | null {
  const value = color.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(value);
  if (hex) {
    let digits = hex[1]!;
    if (digits.length <= 4) {
      digits = [...digits].map((c) => c + c).join("");
    }
    const channel = (i: number) => parseInt(digits.slice(i, i + 2), 16);
    const hasAlpha = digits.length === 8;
    return {
      r: channel(0),
      g: channel(2),
      b: channel(4),
      a: hasAlpha ? channel(6) / 255 : 1,
      format: hasAlpha ? "hexAlpha" : "hex",
    };
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(value);
  if (!fn) return null;
  // Both "rgb(1, 2, 3, 0.5)" and "rgb(1 2 3 / 0.5)".
  const parts = fn[1]!
    .replace("/", " ")
    .split(/[\s,]+/)
    .filter(Boolean);
  if (parts.length !== 3 && parts.length !== 4) return null;
  const [r, g, b] = parts.slice(0, 3).map(parseChannel);
  if ([r, g, b].some((c) => !Number.isFinite(c))) return null;
  const a = parseAlpha(parts[3]);
  return {
    r: r!,
    g: g!,
    b: b!,
    a,
    format: parts.length === 4 ? "rgba" : "rgb",
  };
}

function rgbToHsl({ r, g, b }: Rgba): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue = (p: number, q: number, t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue(p, q, h + 1 / 3) * 255),
    Math.round(hue(p, q, h) * 255),
    Math.round(hue(p, q, h - 1 / 3) * 255),
  ];
}

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, "0");
const roundAlpha = (a: number) => Math.round(a * 1000) / 1000;

function format(parsed: Parsed, r: number, g: number, b: number): string {
  switch (parsed.format) {
    case "hex":
      return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
    case "hexAlpha":
      return `#${hex2(r)}${hex2(g)}${hex2(b)}${hex2(parsed.a * 255)}`;
    case "rgb":
      return `rgb(${r}, ${g}, ${b})`;
    case "rgba":
      return `rgba(${r}, ${g}, ${b}, ${roundAlpha(parsed.a)})`;
  }
}

/**
 * How `color` shows in dark mode: lightness flipped (and kept between
 * `minLightness` and 0.92), saturation eased a little, hue and alpha kept.
 * Colours it cannot read, "transparent" and "none" come back unchanged.
 * Results are cached, so the render loop can call it for every element.
 */
export function getDarkModeColor(
  color: string,
  minLightness: number = MIN_LIGHTNESS,
): string {
  if (PASS_THROUGH.has(color.trim().toLowerCase())) return color;
  const key =
    minLightness === MIN_LIGHTNESS ? color : `${color}|${minLightness}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const parsed = parseColor(color);
  let result = color;
  if (parsed) {
    const [h, s, l] = rgbToHsl(parsed);
    const lightness = clamp(
      1 - l,
      Math.max(MIN_LIGHTNESS, minLightness),
      MAX_LIGHTNESS,
    );
    const [r, g, b] = hslToRgb(h, s * SATURATION_SCALE, lightness);
    result = format(parsed, r, g, b);
  }
  cache.set(key, result);
  return result;
}

/** `color` as it shows on the current paper: changed only in dark mode. */
export function themedColor(color: string, dark: boolean): string {
  return dark ? getDarkModeColor(color) : color;
}

/** WCAG relative luminance, 0 (black) to 1 (white); null if unreadable. */
export function relativeLuminance(color: string): number | null {
  const parsed = parseColor(color);
  if (!parsed) return null;
  const linear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * linear(parsed.r) +
    0.7152 * linear(parsed.g) +
    0.0722 * linear(parsed.b)
  );
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a) ?? 0;
  const lb = relativeLuminance(b) ?? 0;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export const LIGHT_TEXT = "#ffffff";
export const DARK_TEXT = "#121212";

/** White or near-black, whichever reads better on `background`. */
export function readableTextColor(background: string): string {
  return contrastRatio(background, LIGHT_TEXT) >=
    contrastRatio(background, DARK_TEXT)
    ? LIGHT_TEXT
    : DARK_TEXT;
}

/** For tests: forget every cached colour. */
export function clearThemeColorCache(): void {
  cache.clear();
}
