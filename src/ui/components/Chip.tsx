import { StyleSheet, View, type ViewProps } from "react-native";

import { useTheme } from "../theme";
import { radius, space } from "../tokens";
import { Text } from "./Text";

export type ChipProps = ViewProps & {
  label: string;
  tone?: "accent" | "neutral" | "danger";
};

/** A small status label, like the web app's "Pro" or "Locked" chips. */
export function Chip({ label, tone = "accent", style, ...rest }: ChipProps) {
  const { colors } = useTheme();
  const look = {
    accent: { bg: colors.chipBackground, fg: colors.chipText },
    neutral: { bg: colors.backgroundTertiary, fg: colors.textSecondary },
    danger: { bg: colors.backgroundSecondary, fg: colors.textError },
  }[tone];
  return (
    <View {...rest} style={[styles.chip, { backgroundColor: look.bg }, style]}>
      <Text variant="caption1" weight="semibold" style={{ color: look.fg }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    borderRadius: radius.md,
    paddingHorizontal: space(2),
    paddingVertical: space(0.5),
  },
});
