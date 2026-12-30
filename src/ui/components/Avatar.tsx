import { Image, StyleSheet, View } from "react-native";

import { palette } from "../tokens";
import { Text } from "./Text";

export type AvatarProps = {
  name: string;
  imageUrl?: string | null;
  size?: number;
};

const swatches = [
  palette.accent[600],
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#ea580c",
  "#0891b2",
];

/** Two initials from a name, e.g. "Ada Lovelace" → "AL". */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}

function swatchFor(name: string) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return swatches[Math.abs(hash) % swatches.length];
}

export function Avatar({ name, imageUrl, size = 32 }: AvatarProps) {
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (imageUrl) {
    return (
      <Image
        accessibilityLabel={name}
        source={{ uri: imageUrl }}
        style={shape}
      />
    );
  }
  return (
    <View
      accessibilityLabel={name}
      style={[styles.circle, shape, { backgroundColor: swatchFor(name) }]}
    >
      <Text
        weight="semibold"
        tone="onAccent"
        style={{ fontSize: size * 0.4, lineHeight: size * 0.5 }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: "center", justifyContent: "center" },
});
