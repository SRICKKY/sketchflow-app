import { useColorScheme } from "react-native";

import { palette } from "./tokens";

const { neutral, accent, red, white, black } = palette;

/** Semantic colours, named after BoardUI's `--color-*` tokens. */
export type Colors = {
  backgroundFull: string;
  backgroundPrimary: string;
  backgroundPrimaryPressed: string;
  backgroundSecondary: string;
  backgroundTertiary: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textPlaceholder: string;
  textError: string;
  textOnAccent: string;
  iconPrimary: string;
  iconSecondary: string;
  borderDefault: string;
  borderStrong: string;
  borderError: string;
  separator: string;
  focusRing: string;
  accent: string;
  accentPressed: string;
  accentDisabled: string;
  accentDisabledText: string;
  ghostBackground: string;
  ghostPressed: string;
  ghostText: string;
  danger: string;
  dangerPressed: string;
  chipBackground: string;
  chipText: string;
  skeleton: string;
  shadow: string;
};

export const lightColors: Colors = {
  backgroundFull: white,
  backgroundPrimary: white,
  backgroundPrimaryPressed: neutral[200],
  backgroundSecondary: neutral[100],
  backgroundTertiary: neutral[200],
  textPrimary: neutral[950],
  textSecondary: neutral[500],
  textTertiary: neutral[400],
  textPlaceholder: neutral[400],
  textError: red[500],
  textOnAccent: white,
  iconPrimary: neutral[950],
  iconSecondary: neutral[500],
  borderDefault: neutral[200],
  borderStrong: neutral[300],
  borderError: red[500],
  separator: neutral[200],
  focusRing: accent[500],
  accent: accent[600],
  accentPressed: accent[700],
  accentDisabled: neutral[200],
  accentDisabledText: neutral[400],
  ghostBackground: accent[100],
  ghostPressed: accent[200],
  ghostText: accent[700],
  danger: red[600],
  dangerPressed: red[700],
  chipBackground: accent[100],
  chipText: accent[800],
  skeleton: neutral[200],
  shadow: black,
};

export const darkColors: Colors = {
  backgroundFull: neutral[925],
  backgroundPrimary: neutral[800],
  backgroundPrimaryPressed: neutral[700],
  backgroundSecondary: neutral[900],
  backgroundTertiary: neutral[800],
  textPrimary: neutral[50],
  textSecondary: neutral[400],
  textTertiary: neutral[600],
  textPlaceholder: neutral[500],
  textError: red[400],
  textOnAccent: white,
  iconPrimary: neutral[50],
  iconSecondary: neutral[400],
  borderDefault: neutral[700],
  borderStrong: neutral[600],
  borderError: red[400],
  separator: neutral[800],
  focusRing: accent[400],
  accent: accent[600],
  accentPressed: accent[700],
  accentDisabled: neutral[800],
  accentDisabledText: neutral[500],
  ghostBackground: accent[900],
  ghostPressed: accent[800],
  ghostText: accent[300],
  danger: red[600],
  dangerPressed: red[700],
  chipBackground: accent[900],
  chipText: accent[200],
  skeleton: neutral[800],
  shadow: black,
};

export type Theme = {
  scheme: "light" | "dark";
  colors: Colors;
};

/** The theme for the phone's light or dark setting. */
export function useTheme(): Theme {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  return { scheme, colors: scheme === "dark" ? darkColors : lightColors };
}
