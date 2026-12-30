import { Lock, MoreHorizontal, Star } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";

import type { Board } from "@/api";
import { timeAgo } from "@/lib/time";
import { Chip, radius, space, Text, useTheme } from "@/ui";

import { BoardThumbnail } from "./BoardThumbnail";

type Props = {
  board: Board;
  onPress: () => void;
  onMore: () => void;
  /** Shared boards say whose they are. */
  showOwner?: boolean;
  /** Trashed boards have no thumbnail and say when they were deleted. */
  trashed?: boolean;
};

export function BoardCard({
  board,
  onPress,
  onMore,
  showOwner,
  trashed,
}: Props) {
  const { colors } = useTheme();
  const edited = `${trashed ? "Deleted" : "Edited"} ${timeAgo(board.updatedAt)}`;
  const owner = showOwner && board.ownerName ? board.ownerName : null;
  const detail = owner ? `${owner}, ${edited}` : edited;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onMore}
      accessibilityRole="button"
      accessibilityLabel={`${board.name}, ${detail}${board.locked ? ", locked" : ""}`}
      accessibilityHint="Opens the board. Long press for more actions."
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.backgroundPrimary,
          borderColor: colors.borderDefault,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.thumb}>
        <BoardThumbnail
          boardId={board.id}
          updatedAt={board.updatedAt}
          enabled={!trashed}
        />
        <View style={styles.badges} pointerEvents="none">
          {board.locked ? (
            <View style={styles.lockedChip}>
              <Lock size={12} color={colors.textSecondary} />
              <Chip label="Locked" tone="neutral" />
            </View>
          ) : null}
          {board.isFavorite && !trashed ? (
            <Star size={16} color="#f59f00" fill="#fcc419" />
          ) : null}
        </View>
      </View>
      <View style={[styles.footer, { borderTopColor: colors.borderDefault }]}>
        <View style={styles.text}>
          <Text weight="semibold" numberOfLines={1}>
            {board.name}
          </Text>
          {owner ? (
            <Text variant="caption1" tone="secondary" numberOfLines={1}>
              {owner}
            </Text>
          ) : null}
          <Text variant="caption1" tone="secondary" numberOfLines={1}>
            {edited}
          </Text>
        </View>
        <Pressable
          onPress={onMore}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`More actions for ${board.name}`}
          style={({ pressed }) => [
            styles.more,
            pressed && { backgroundColor: colors.backgroundTertiary },
          ]}
        >
          <MoreHorizontal size={18} color={colors.iconSecondary} />
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius["2xl"],
    overflow: "hidden",
  },
  thumb: { aspectRatio: 4 / 3 },
  badges: {
    position: "absolute",
    top: space(2),
    left: space(2),
    right: space(2),
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  lockedChip: { flexDirection: "row", alignItems: "center", gap: space(1) },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(1),
    paddingLeft: space(3),
    paddingRight: space(1.5),
    paddingVertical: space(2.5),
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1, gap: space(0.5) },
  more: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
