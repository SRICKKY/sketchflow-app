import { useRouter } from "expo-router";
import {
  Copy,
  ExternalLink,
  Pencil,
  Star,
  StarOff,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { Alert } from "react-native";

import {
  type Board,
  duplicateBoard,
  renameBoard,
  setFavorite,
  trashBoard,
  userFacingErrorMessage,
} from "@/api";
import { PromptDialog, Sheet, SheetAction } from "@/ui";

export const BOARD_NAME_MAX = 80;

type Props = {
  /** The board whose actions are open; null closes the sheet. */
  board: Board | null;
  onClose: () => void;
  onChanged: (board: Board) => void;
  onRemoved: (id: string) => void;
  onCreated: (board: Board) => void;
};

/** The sheet of things to do with one board, and the dialogs it opens. */
export function BoardActions({
  board,
  onClose,
  onChanged,
  onRemoved,
  onCreated,
}: Props) {
  const router = useRouter();
  const [renaming, setRenaming] = useState<Board | null>(null);
  const isOwner = board?.role === "OWNER";

  const fail = (error: unknown, fallback: string) =>
    Alert.alert(
      "Something went wrong",
      userFacingErrorMessage(error, fallback),
    );

  const run = (action: (board: Board) => void) => () => {
    if (!board) return;
    onClose();
    action(board);
  };

  const toggleStar = async (target: Board) => {
    const next = !target.isFavorite;
    onChanged({ ...target, isFavorite: next });
    try {
      await setFavorite(target.id, next);
    } catch (error) {
      onChanged(target);
      fail(error, "We couldn't update your starred boards. Please try again.");
    }
  };

  const duplicate = async (target: Board) => {
    try {
      onCreated(await duplicateBoard(target.id));
    } catch (error) {
      fail(error, "We couldn't duplicate the board. Please try again.");
    }
  };

  const confirmTrash = (target: Board) =>
    Alert.alert(
      `Move “${target.name}” to Trash?`,
      "Nobody can open it while it's in Trash. You can restore it from Trash.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Move to Trash",
          style: "destructive",
          onPress: async () => {
            try {
              await trashBoard(target.id);
              onRemoved(target.id);
            } catch (error) {
              fail(
                error,
                "We couldn't move the board to Trash. Please try again.",
              );
            }
          },
        },
      ],
    );

  return (
    <>
      <Sheet
        visible={board !== null}
        onClose={onClose}
        title={board?.name}
        subtitle={
          board?.locked ? "Locked on the Free plan: view only" : undefined
        }
      >
        <SheetAction
          label="Open"
          icon={ExternalLink}
          onPress={run((b) => router.push(`/board/${b.id}`))}
        />
        {isOwner ? (
          <SheetAction
            label="Rename"
            icon={Pencil}
            onPress={run(setRenaming)}
          />
        ) : null}
        <SheetAction label="Duplicate" icon={Copy} onPress={run(duplicate)} />
        <SheetAction
          label={board?.isFavorite ? "Remove star" : "Star"}
          icon={board?.isFavorite ? StarOff : Star}
          onPress={run(toggleStar)}
        />
        {isOwner ? (
          <SheetAction
            label="Move to Trash"
            icon={Trash2}
            destructive
            onPress={run(confirmTrash)}
          />
        ) : null}
      </Sheet>
      <PromptDialog
        visible={renaming !== null}
        title="Rename board"
        label="Name"
        initialValue={renaming?.name}
        maxLength={BOARD_NAME_MAX}
        confirmLabel="Rename"
        onCancel={() => setRenaming(null)}
        onSubmit={async (name) => {
          if (!renaming) return;
          try {
            onChanged(await renameBoard(renaming.id, name));
            setRenaming(null);
          } catch (error) {
            throw new Error(
              userFacingErrorMessage(
                error,
                "We couldn't rename the board. Please try again.",
              ),
            );
          }
        }}
      />
    </>
  );
}
