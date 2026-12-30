import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { useTheme } from "../theme";
import { radius, space } from "../tokens";
import { Text } from "./Text";

export type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  body?: string;
  /** Usually a Button that fixes the empty state. */
  action?: ReactNode;
};

/** What a list shows when it has nothing in it. */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <View style={[styles.icon, { backgroundColor: colors.ghostBackground }]}>
        <Icon size={24} color={colors.ghostText} />
      </View>
      <Text variant="headline" weight="semibold" style={styles.center}>
        {title}
      </Text>
      {body ? (
        <Text tone="secondary" style={styles.center}>
          {body}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    gap: space(2),
    paddingVertical: space(12),
    paddingHorizontal: space(6),
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space(1),
  },
  center: { textAlign: "center" },
});
