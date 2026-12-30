import { Text as RNText, type TextProps as RNTextProps } from "react-native";

import { type Colors, useTheme } from "../theme";
import {
  fontFamily,
  type FontWeightName,
  typeRamp,
  type TypeRampName,
} from "../tokens";

export type TextProps = RNTextProps & {
  variant?: TypeRampName;
  weight?: FontWeightName;
  tone?: "primary" | "secondary" | "tertiary" | "error" | "accent" | "onAccent";
};

const toneColor = (colors: Colors, tone: NonNullable<TextProps["tone"]>) =>
  ({
    primary: colors.textPrimary,
    secondary: colors.textSecondary,
    tertiary: colors.textTertiary,
    error: colors.textError,
    accent: colors.ghostText,
    onAccent: colors.textOnAccent,
  })[tone];

/** Text in BoardUI's type ramp, e.g. `variant="title1" weight="semibold"`. */
export function Text({
  variant = "body",
  weight = "regular",
  tone = "primary",
  style,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      {...rest}
      style={[
        typeRamp[variant],
        { fontFamily: fontFamily[weight], color: toneColor(colors, tone) },
        style,
      ]}
    />
  );
}
