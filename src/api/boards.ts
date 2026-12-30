import { apiBytes, apiRequest } from "./http";
import { invalidResponse, isRecord } from "./parse";
import type { WorkspaceRole, WorkspaceSummary } from "./workspaces";

export type BoardRole = "OWNER" | "EDITOR" | "VIEWER";

export type Board = {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string | null;
  workspaceId: string | null;
  role: BoardRole;
  createdAt: string;
  updatedAt: string;
  elementCount: number;
  isFavorite: boolean;
  /** On Free, boards beyond the 3 kept editable can be viewed but not edited. */
  locked: boolean;
};

/** Which boards a list shows: the workspace's, starred, shared or trashed. */
export type BoardScope = "owned" | "favorites" | "shared" | "trash";

export type BoardPage = { items: Board[]; nextCursor: string | null };

export type Capabilities = {
  isPro: boolean;
  ownedBoards: number;
  /** 3 on Free, null on Pro. */
  maxOwnedBoards: number | null;
  canCreateBoard: boolean;
};

export type Dashboard = {
  capabilities: Capabilities;
  activeWorkspace: {
    id: string;
    name: string;
    isPersonal: boolean;
    planTier: "FREE" | "PRO";
    role: WorkspaceRole;
  };
  workspaces: WorkspaceSummary[];
  counts: { favorites: number; trash: number };
};

export type BoardSnapshot = {
  boardId: string;
  revision: number;
  elements: Record<string, unknown>[];
};

const isBoard = (value: unknown): value is Board =>
  isRecord(value) &&
  typeof value.id === "string" &&
  typeof value.name === "string" &&
  typeof value.updatedAt === "string" &&
  ["OWNER", "EDITOR", "VIEWER"].includes(String(value.role));

function parseBoard(value: unknown): Board {
  if (!isBoard(value)) throw invalidResponse("board");
  return {
    ...value,
    isFavorite: value.isFavorite === true,
    locked: value.locked === true,
  };
}

const boardPath = (id: string) => `/boards/${encodeURIComponent(id)}`;

export async function getDashboard(signal?: AbortSignal): Promise<Dashboard> {
  const body = await apiRequest<unknown>("/dashboard", { signal });
  if (
    !isRecord(body) ||
    !isRecord(body.capabilities) ||
    !isRecord(body.activeWorkspace) ||
    !Array.isArray(body.workspaces)
  ) {
    throw invalidResponse("dashboard");
  }
  const counts = isRecord(body.counts) ? body.counts : {};
  return {
    capabilities: body.capabilities as Capabilities,
    activeWorkspace: body.activeWorkspace as Dashboard["activeWorkspace"],
    workspaces: body.workspaces as WorkspaceSummary[],
    counts: {
      favorites: Number(counts.favorites ?? 0),
      trash: Number(counts.trash ?? 0),
    },
  };
}

export async function listBoards(
  input: { scope: BoardScope; query?: string; cursor?: string; limit?: number },
  signal?: AbortSignal,
): Promise<BoardPage> {
  const params = new URLSearchParams({
    scope: input.scope,
    limit: String(input.limit ?? 20),
  });
  const query = input.query?.trim();
  if (query) params.set("q", query);
  if (input.cursor) params.set("cursor", input.cursor);
  const body = await apiRequest<unknown>(`/boards?${params}`, { signal });
  if (!isRecord(body) || !Array.isArray(body.items)) {
    throw invalidResponse("board");
  }
  return {
    items: body.items.map(parseBoard),
    nextCursor: typeof body.nextCursor === "string" ? body.nextCursor : null,
  };
}

export async function createBoard(name?: string): Promise<Board> {
  const trimmed = name?.trim();
  return parseBoard(
    await apiRequest("/boards", {
      method: "POST",
      json: trimmed ? { name: trimmed } : {},
    }),
  );
}

export async function renameBoard(id: string, name: string): Promise<Board> {
  return parseBoard(
    await apiRequest(boardPath(id), {
      method: "PATCH",
      json: { name: name.trim() },
    }),
  );
}

export async function duplicateBoard(id: string): Promise<Board> {
  return parseBoard(
    await apiRequest(`${boardPath(id)}/duplicate`, {
      method: "POST",
      json: {},
    }),
  );
}

/** Moves the board to Trash. */
export async function trashBoard(id: string): Promise<void> {
  await apiRequest(boardPath(id), { method: "DELETE" });
}

export async function restoreBoard(id: string): Promise<void> {
  await apiRequest(`/trash/${encodeURIComponent(id)}/restore`, {
    method: "POST",
  });
}

export async function deleteBoardForever(id: string): Promise<void> {
  await apiRequest(`/trash/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function setFavorite(
  id: string,
  favorite: boolean,
): Promise<void> {
  await apiRequest(`${boardPath(id)}/favorite`, {
    method: favorite ? "PUT" : "DELETE",
  });
}

export async function getBoard(
  id: string,
  signal?: AbortSignal,
): Promise<Board> {
  return parseBoard(await apiRequest(boardPath(id), { signal }));
}

export async function getBoardSnapshot(
  id: string,
  signal?: AbortSignal,
): Promise<BoardSnapshot> {
  const body = await apiRequest<unknown>(`${boardPath(id)}/snapshot`, {
    signal,
  });
  if (!isRecord(body) || !Array.isArray(body.elements)) {
    throw invalidResponse("board");
  }
  return {
    boardId: String(body.boardId),
    revision: Number(body.revision ?? 0),
    elements: body.elements.filter(isRecord),
  };
}

/** An image uploaded to a board, as encoded bytes, or null if it is gone. */
export function getBoardAsset(
  assetId: string,
  signal?: AbortSignal,
): Promise<Uint8Array | null> {
  return apiBytes(`/uploads/${encodeURIComponent(assetId)}`, signal);
}

/**
 * Saves changed and deleted elements. The API answers 409 when someone else
 * changed one of these elements since `baseRevision`.
 */
export async function patchBoardElements(
  id: string,
  body: {
    baseRevision: number;
    clientOperationId: string;
    upserts: Record<string, unknown>[];
    deletedIds: string[];
  },
): Promise<{ revision: number }> {
  const result = await apiRequest<unknown>(`${boardPath(id)}/elements`, {
    method: "PATCH",
    json: body,
  });
  if (!isRecord(result) || typeof result.revision !== "number") {
    throw invalidResponse("board");
  }
  return { revision: result.revision };
}
