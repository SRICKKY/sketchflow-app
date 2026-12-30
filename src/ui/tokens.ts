/**
 * Design tokens, ported from BoardUI (the web app's component kit:
 * sketchflow-ui/src/components/boardui/styles/theme.css and typography.css).
 *
 * BoardUI's own accent is blue and the web app tints it teal; the app uses
 * the emerald of the SketchFlow logo.
 */

export const palette = {
  white: "#ffffff",
  black: "#000000",
  neutral: {
    50: "#fafafa",
    100: "#f7f7f7",
    200: "#ebebeb",
    300: "#d4d4d4",
    400: "#a3a3a3",
    500: "#737373",
    600: "#525252",
    700: "#404040",
    800: "#262626",
    900: "#171717",
    925: "#121212",
    950: "#0a0a0a",
  },
  accent: {
    50: "#ecfdf5",
    100: "#d1fae5",
    200: "#a7f3d0",
    300: "#6ee7b7",
    400: "#34d399",
    500: "#10b981",
    600: "#059669",
    700: "#047857",
    800: "#065f46",
    900: "#064e3b",
    950: "#022c22",
  },
  red: {
    100: "#fee2e2",
    300: "#fca5a5",
    400: "#f87171",
    500: "#ef4444",
    600: "#dc2626",
    700: "#b91c1c",
    900: "#7f1d1d",
  },
} as const;

/** Corner radii in BoardUI's scale (Tailwind v4 names). */
export const radius = {
  xs: 2,
  sm: 4,
  md: 6,
  lg: 8,
  "2lg": 10,
  xl: 12,
  "2xl": 16,
  "2.5xl": 20,
  full: 999,
} as const;

/** 4-point spacing, as Tailwind's `p-1` = 4px. */
export const space = (steps: number) => steps * 4;

/** Inter, one family per weight: Android ignores fontWeight on custom fonts. */
export const fontFamily = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
} as const;

export type FontWeightName = keyof typeof fontFamily;

/** BoardUI's type ramp: size / line height / letter spacing. */
export const typeRamp = {
  display4: { fontSize: 32, lineHeight: 44, letterSpacing: 0 },
  title1: { fontSize: 24, lineHeight: 34, letterSpacing: 0 },
  title2: { fontSize: 20, lineHeight: 26, letterSpacing: 0 },
  title3: { fontSize: 18, lineHeight: 24, letterSpacing: 0 },
  headline: { fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  body: { fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  body2: { fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  caption1: { fontSize: 12, lineHeight: 16, letterSpacing: 0.15 },
  caption2: { fontSize: 11, lineHeight: 15, letterSpacing: 0.2 },
} as const;

export type TypeRampName = keyof typeof typeRamp;
