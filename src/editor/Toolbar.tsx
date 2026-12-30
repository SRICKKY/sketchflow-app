import {
  Circle,
  Diamond,
  Eraser,
  Hand,
  type LucideIcon,
  MousePointer2,
  MoveUpRight,
  Palette,
  Pencil,
  Slash,
  Square,
  StickyNote,
  Type,
} from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { radius, space, useTheme } from "@/ui";

import type { Tool } from "./store";

const TOOLS: { tool: Tool; icon: LucideIcon; label: string }[] = [
  { tool: "select", icon: MousePointer2, label: "Select" },
  { tool: "hand", icon: Hand, label: "Hand" },
  { tool: "rectangle", icon: Square, label: "Rectangle" },
  { tool: "ellipse", icon: Circle, label: "Ellipse" },
  { tool: "diamond", icon: Diamond, label: "Diamond" },
  { tool: "arrow", icon: MoveUpRight, label: "Arrow" },
  { tool: "line", icon: Slash, label: "Line" },
  { tool: "pen", icon: Pencil, label: "Pen" },
  { tool: "text", icon: Type, label: "Text" },
  { tool: "note", icon: StickyNote, label: "Note" },
  { tool: "eraser", icon: Eraser, label: "Eraser" },
];

interface ToolbarProps {
  tool: Tool;
  onTool: (tool: Tool) => void;
  onStyle: () => void;
}

/** The drawing tools along the bottom of an editable board. */
export function Toolbar({ tool, onTool, onStyle }: ToolbarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.backgroundFull,
          borderTopColor: colors.separator,
          paddingBottom: Math.max(insets.bottom, space(2)),
        },
      ]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        accessibilityRole="toolbar"
      >
        {TOOLS.map(({ tool: value, icon: Icon, label }) => {
          const active = value === tool;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              onPress={() => onTool(value)}
              style={({ pressed }) => [
                styles.tool,
                {
                  backgroundColor: active
                    ? colors.accent
                    : pressed
                      ? colors.ghostPressed
                      : "transparent",
                },
              ]}
            >
              <Icon
                size={22}
                color={active ? colors.textOnAccent : colors.iconPrimary}
              />
            </Pressable>
          );
        })}
        <View style={[styles.divider, { backgroundColor: colors.separator }]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Style"
          onPress={onStyle}
          style={({ pressed }) => [
            styles.tool,
            { backgroundColor: pressed ? colors.ghostPressed : "transparent" },
          ]}
        >
          <Palette size={22} color={colors.iconPrimary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space(2),
  },
  row: {
    paddingHorizontal: space(2),
    gap: space(1),
    alignItems: "center",
  },
  tool: {
    width: 44,
    height: 44,
    borderRadius: radius.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    marginHorizontal: space(1),
  },
});
