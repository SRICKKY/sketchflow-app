import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  StyleSheet,
  View,
} from "react-native";

import { type Colors, useTheme } from "../theme";
import { radius, space } from "../tokens";
import { Text } from "./Text";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "large" | "medium" | "small";

export type ButtonProps = Omit<PressableProps, "children"> & {
  label: string;
  variant?: Variant;
  /** large (44pt) is the touch-friendly default; medium and small follow BoardUI. */
  size?: Size;
  icon?: LucideIcon;
  /** A custom icon, e.g. a brand mark; used when `icon` is not set. */
  renderIcon?: (props: { size: number; color: string }) => ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
};

const sizes: Record<
  Size,
  { height: number; radius: number; padding: number; icon: number }
> = {
  large: { height: 44, radius: radius.xl, padding: space(4), icon: 18 },
  medium: { height: 36, radius: radius["2lg"], padding: space(3), icon: 16 },
  small: { height: 32, radius: radius.lg, padding: space(2), icon: 14 },
};

function variantColors(
  colors: Colors,
  variant: Variant,
  pressed: boolean,
  disabled: boolean,
) {
  if (disabled) {
    return {
      background:
        variant === "secondary"
          ? colors.backgroundSecondary
          : colors.accentDisabled,
      border: variant === "secondary" ? colors.borderDefault : "transparent",
      text: colors.accentDisabledText,
    };
  }
  switch (variant) {
    case "primary":
      return {
        background: pressed ? colors.accentPressed : colors.accent,
        border: "transparent",
        text: colors.textOnAccent,
      };
    case "danger":
      return {
        background: pressed ? colors.dangerPressed : colors.danger,
        border: "transparent",
        text: colors.textOnAccent,
      };
    case "ghost":
      return {
        background: pressed ? colors.ghostPressed : colors.ghostBackground,
        border: "transparent",
        text: colors.ghostText,
      };
    case "secondary":
      return {
        background: pressed
          ? colors.backgroundPrimaryPressed
          : colors.backgroundPrimary,
        border: colors.borderDefault,
        text: colors.textPrimary,
      };
  }
}

export function Button({
  label,
  variant = "primary",
  size = "large",
  icon: Icon,
  renderIcon,
  loading = false,
  fullWidth = false,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const s = sizes[size];
  const isDisabled = Boolean(disabled) || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      {...rest}
      style={(state) => {
        const c = variantColors(
          colors,
          variant,
          state.pressed,
          Boolean(disabled),
        );
        return [
          styles.base,
          {
            height: s.height,
            borderRadius: s.radius,
            paddingHorizontal: s.padding,
            backgroundColor: c.background,
            borderColor: c.border,
          },
          variant !== "ghost" && !disabled && styles.shadow,
          fullWidth && styles.fullWidth,
          typeof style === "function" ? style(state) : style,
        ];
      }}
    >
      {({ pressed }) => {
        const c = variantColors(colors, variant, pressed, Boolean(disabled));
        return (
          <View style={styles.content}>
            {loading ? (
              <ActivityIndicator size="small" color={c.text} />
            ) : Icon ? (
              <Icon size={s.icon} color={c.text} strokeWidth={2} />
            ) : renderIcon ? (
              renderIcon({ size: s.icon, color: c.text })
            ) : null}
            <Text
              variant={size === "small" ? "body2" : "body"}
              weight="medium"
              style={{ color: c.text }}
            >
              {label}
            </Text>
          </View>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
  content: { flexDirection: "row", alignItems: "center", gap: space(2) },
  // BoardUI's shadow-xs: a 1px, 5% drop.
  shadow: {
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 1,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  fullWidth: { alignSelf: "stretch" },
});
