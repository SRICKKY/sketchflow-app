import {
  type SkFont,
  Skia,
  type SkTypeface,
  useTypeface,
} from "@shopify/react-native-skia";
import { useMemo } from "react";

import type { FontFamily, FontSpec, Measure } from "./scene";

export type Typefaces = Record<FontFamily, SkTypeface>;

/**
 * The canvas fonts, the same files the backend renders with. Null until
 * they have all loaded.
 */
export function useCanvasTypefaces(): Typefaces | null {
  const sans = useTypeface(require("../../assets/fonts/Geist.ttf"));
  const serif = useTypeface(require("../../assets/fonts/Gelasio.ttf"));
  const mono = useTypeface(require("../../assets/fonts/GeistMono.ttf"));
  const sketch = useTypeface(require("../../assets/fonts/ShantellSans.ttf"));
  const display = useTypeface(require("../../assets/fonts/Outfit.ttf"));
  const script = useTypeface(require("../../assets/fonts/DancingScript.ttf"));
  const heading = useTypeface(require("../../assets/fonts/LilitaOne.ttf"));
  return useMemo(
    () =>
      sans && serif && mono && sketch && display && script && heading
        ? { sans, serif, mono, sketch, display, script, heading }
        : null,
    [sans, serif, mono, sketch, display, script, heading],
  );
}

/** Fonts for one set of typefaces, made once per family, weight and size. */
export class FontCache {
  private fonts = new Map<string, SkFont>();
  private ascents = new Map<FontFamily, number>();

  constructor(private readonly typefaces: Typefaces) {}

  font(spec: FontSpec, italic = false): SkFont {
    const key = `${spec.family}|${spec.bold}|${italic}|${spec.size}`;
    let font = this.fonts.get(key);
    if (!font) {
      font = Skia.Font(this.typefaces[spec.family], spec.size);
      // The bundled faces are variable fonts at their regular weight.
      if (spec.bold) font.setEmbolden(true);
      if (italic) font.setSkewX(-0.2);
      this.fonts.set(key, font);
    }
    return font;
  }

  /** Glyph advances, as the canvas's `measureText` and the server measure. */
  readonly measure: Measure = (text, spec) => {
    if (text.length === 0) return 0;
    const font = this.font(spec);
    const widths = font.getGlyphWidths(font.getGlyphIDs(text));
    let total = 0;
    for (const width of widths) total += width;
    return total;
  };

  /**
   * How far the top of the em box sits above the baseline, as a fraction
   * of the font size: the canvas draws text from the top of its line.
   */
  ascent(family: FontFamily): number {
    let ascent = this.ascents.get(family);
    if (ascent === undefined) {
      const metrics = this.font({
        family,
        bold: false,
        size: 100,
      }).getMetrics();
      const up = -metrics.ascent;
      const down = metrics.descent;
      ascent = up + down > 0 ? up / (up + down) : 0.8;
      this.ascents.set(family, ascent);
    }
    return ascent;
  }
}

/** The canvas fonts with a measuring cache, or null while they load. */
export function useFontCache(): FontCache | null {
  const typefaces = useCanvasTypefaces();
  return useMemo(
    () => (typefaces ? new FontCache(typefaces) : null),
    [typefaces],
  );
}
