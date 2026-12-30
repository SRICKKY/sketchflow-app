import type { LucideIcon } from "lucide-react-native";
import { Pressable, type PressableProps, StyleSheet, View } from "react-native";

import { useTheme } from "../theme";
import { radius } from "../tokens";
import { Text } from "./Text";

export type IconButtonProps = Omit<PressableProps, "children"> & {
  icon: LucideIcon;
  /** Read by screen readers; the button has no visible text. */
  accessibilityLabel: string;
  /** A count shown in a dot on the corner, e.g. unread notifications. */
  badge?: number;
  size?: number;
};

/** A round, borderless button that shows only an icon. */
export function IconButton({
  icon: Icon,
  badge,
  size = 40,
  style,
  ...rest
}: IconButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={4}
      {...rest}
      style={(state) => [
        styles.button,
        {
          width: size,
          height: size,
          backgroundColor: state.pressed
            ? colors.backgroundTertiary
            : "transparent",
        },
        typeof style === "function" ? style(state) : style,
      ]}
    >
      <Icon size={Math.round(size * 0.5)} color={colors.iconPrimary} />
      {badge ? (
        <View
          style={[styles.badge, { backgroundColor: colors.accent }]}
          importantForAccessibility="no"
        >
          <Text variant="caption2" weight="semibold" tone="onAccent">
            {badge > 99 ? "99+" : badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 2,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
});
