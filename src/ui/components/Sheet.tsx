import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "../theme";
import { radius, space } from "../tokens";
import { Text } from "./Text";

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
};

/** A panel that rises from the bottom of the screen, e.g. a board's actions. */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: SheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
      />
      <View
        style={[
          styles.panel,
          {
            backgroundColor: colors.backgroundPrimary,
            paddingBottom: Math.max(insets.bottom, space(4)),
          },
        ]}
      >
        <View
          style={[styles.grabber, { backgroundColor: colors.borderStrong }]}
        />
        {title ? (
          <View style={styles.heading}>
            <Text variant="headline" weight="semibold" numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="body2" tone="secondary" numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        ) : null}
        {children}
      </View>
    </Modal>
  );
}

export type SheetActionProps = {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  destructive?: boolean;
};

/** One row in a Sheet. */
export function SheetAction({
  label,
  icon: Icon,
  onPress,
  destructive,
}: SheetActionProps) {
  const { colors } = useTheme();
  const color = destructive ? colors.textError : colors.textPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        pressed && { backgroundColor: colors.backgroundSecondary },
      ]}
    >
      <Icon
        size={20}
        color={destructive ? colors.textError : colors.iconSecondary}
      />
      <Text style={{ color }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: radius["2.5xl"],
    borderTopRightRadius: radius["2.5xl"],
    paddingTop: space(2),
    paddingHorizontal: space(2),
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: 3,
    marginBottom: space(2),
  },
  heading: {
    paddingHorizontal: space(3),
    paddingBottom: space(2),
    gap: space(0.5),
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    minHeight: 48,
    paddingHorizontal: space(3),
    borderRadius: radius.xl,
  },
});
