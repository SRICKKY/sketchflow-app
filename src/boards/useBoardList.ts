import { useCallback, useEffect, useState } from "react";

import {
  type Board,
  type BoardScope,
  listBoards,
  userFacingErrorMessage,
} from "@/api";

const LOAD_ERROR = "We couldn't load your boards. Please try again.";

type Loaded = {
  /** Which list these rows belong to; a different key means it is loading. */
  key: string;
  items: Board[];
  nextCursor: string | null;
  error: string | null;
};

export type BoardList = {
  items: Board[];
  /** True until the first page of this list arrives. */
  loading: boolean;
  error: string | null;
  refreshing: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  /** `quiet` reloads without the pull-to-refresh spinner, e.g. on return. */
  refresh: (options?: { quiet?: boolean }) => Promise<void>;
  loadMore: () => Promise<void>;
  /** Local changes after an action, so the list needn't reload. */
  replace: (board: Board) => void;
  remove: (id: string) => void;
  prepend: (board: Board) => void;
};

/**
 * One page at a time of a board list. `workspaceId` is only there to
 * reload the list when the active workspace changes.
 */
export function useBoardList(
  scope: BoardScope,
  query: string,
  workspaceId: string | null,
): BoardList {
  const key = `${workspaceId}|${scope}|${query.trim()}`;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (!workspaceId) return;
    const controller = new AbortController();
    listBoards({ scope, query }, controller.signal).then(
      (page) => {
        if (controller.signal.aborted) return;
        setLoaded({
          key,
          items: page.items,
          nextCursor: page.nextCursor,
          error: null,
        });
      },
      (error) => {
        if (controller.signal.aborted) return;
        setLoaded({
          key,
          items: [],
          nextCursor: null,
          error: userFacingErrorMessage(error, LOAD_ERROR),
        });
      },
    );
    return () => controller.abort();
  }, [key, scope, query, workspaceId]);

  const current = loaded?.key === key ? loaded : null;

  const refresh = useCallback(
    async (options?: { quiet?: boolean }) => {
      const quiet = options?.quiet === true;
      if (!quiet) setRefreshing(true);
      try {
        const page = await listBoards({ scope, query });
        setLoaded({
          key,
          items: page.items,
          nextCursor: page.nextCursor,
          error: null,
        });
      } catch (error) {
        setLoaded((prev) => ({
          key,
          items: prev?.key === key ? prev.items : [],
          nextCursor: prev?.key === key ? prev.nextCursor : null,
          error: userFacingErrorMessage(error, LOAD_ERROR),
        }));
      } finally {
        if (!quiet) setRefreshing(false);
      }
    },
    [key, scope, query],
  );

  const cursor = current?.nextCursor ?? null;
  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await listBoards({ scope, query, cursor });
      setLoaded((prev) =>
        prev?.key === key
          ? {
              ...prev,
              // A board edited meanwhile can appear on two pages.
              items: [
                ...prev.items,
                ...page.items.filter(
                  (board) => !prev.items.some((b) => b.id === board.id),
                ),
              ],
              nextCursor: page.nextCursor,
            }
          : prev,
      );
    } catch {
      // Scrolling to the end again retries.
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore, key, scope, query]);

  const edit = useCallback(
    (change: (items: Board[]) => Board[]) =>
      setLoaded((prev) =>
        prev?.key === key ? { ...prev, items: change(prev.items) } : prev,
      ),
    [key],
  );

  return {
    items: current?.items ?? [],
    loading: !current,
    error: current?.error ?? null,
    refreshing,
    loadingMore,
    hasMore: Boolean(cursor),
    refresh,
    loadMore,
    replace: useCallback(
      (board) =>
        edit((items) => items.map((b) => (b.id === board.id ? board : b))),
      [edit],
    ),
    remove: useCallback(
      (id) => edit((items) => items.filter((b) => b.id !== id)),
      [edit],
    ),
    prepend: useCallback(
      (board) =>
        edit((items) => [board, ...items.filter((b) => b.id !== board.id)]),
      [edit],
    ),
  };
}
