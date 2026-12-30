import type { Capabilities } from "@/api";

/** What the plan allows, when it limits boards; null on Pro. */
export function planLimitText(capabilities: Capabilities | undefined) {
  const max = capabilities?.maxOwnedBoards;
  if (capabilities == null || max == null) return null;
  if (max === 0) {
    return "This workspace is on the Free plan, so its boards are read-only.";
  }
  return capabilities.canCreateBoard
    ? `${capabilities.ownedBoards} of ${max} boards used on the Free plan.`
    : `All ${max} boards on the Free plan are used. Move a board to Trash to make room.`;
}
