import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react-native";

import * as api from "@/api";
import { BoardCard, useBoardList } from "@/boards";
import { planLimitText } from "@/boards/planLimit";

jest.mock("@/api", () => ({
  ...jest.requireActual("@/api"),
  listBoards: jest.fn(),
  getBoardSnapshot: jest.fn(() => new Promise(() => undefined)),
}));

const mocked = api as jest.Mocked<typeof api>;

const board = (id: string, extra: Partial<api.Board> = {}): api.Board => ({
  id,
  name: `Board ${id}`,
  ownerId: "u1",
  ownerName: "Ada",
  workspaceId: "w1",
  role: "OWNER",
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: new Date().toISOString(),
  elementCount: 0,
  isFavorite: false,
  locked: false,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  mocked.listBoards.mockReset();
});

describe("useBoardList", () => {
  it("loads, pages without duplicates and reloads for another workspace", async () => {
    mocked.listBoards
      .mockResolvedValueOnce({
        items: [board("a"), board("b")],
        nextCursor: "c1",
      })
      .mockResolvedValueOnce({
        items: [board("b"), board("c")],
        nextCursor: null,
      })
      .mockResolvedValueOnce({ items: [board("z")], nextCursor: null });

    const { result, rerender } = await renderHook(
      ({ workspace }: { workspace: string }) =>
        useBoardList("owned", "", workspace),
      { initialProps: { workspace: "w1" } },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasMore).toBe(true);

    await act(() => result.current.loadMore());
    expect(result.current.items.map((b) => b.id)).toEqual(["a", "b", "c"]);
    expect(mocked.listBoards).toHaveBeenLastCalledWith({
      scope: "owned",
      query: "",
      cursor: "c1",
    });

    await rerender({ workspace: "w2" });
    await waitFor(() =>
      expect(result.current.items.map((b) => b.id)).toEqual(["z"]),
    );
  });

  it("keeps the error to show with a retry", async () => {
    mocked.listBoards.mockRejectedValueOnce(new api.ApiError("x", 0));
    const { result } = await renderHook(() =>
      useBoardList("favorites", "", "w1"),
    );
    await waitFor(() =>
      expect(result.current.error).toBe(api.API_CONNECTION_ERROR_MESSAGE),
    );
  });

  it("waits for a workspace before loading", async () => {
    await renderHook(() => useBoardList("owned", "", null));
    expect(mocked.listBoards).not.toHaveBeenCalled();
  });
});

describe("BoardCard", () => {
  it("shows the name, lock and owner, and opens actions", async () => {
    const onMore = jest.fn();
    await render(
      <BoardCard
        board={board("a", { locked: true, ownerName: "Grace" })}
        showOwner
        onPress={jest.fn()}
        onMore={onMore}
      />,
    );
    expect(screen.getByText("Board a")).toBeTruthy();
    expect(screen.getByText("Locked")).toBeTruthy();
    expect(screen.getByText("Grace")).toBeTruthy();
    expect(screen.getByText(/^Edited/)).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "More actions for Board a" }),
    );
    expect(onMore).toHaveBeenCalled();
  });
});

describe("planLimitText", () => {
  const caps = (over: Partial<api.Capabilities>): api.Capabilities => ({
    isPro: false,
    ownedBoards: 0,
    maxOwnedBoards: 0,
    canCreateBoard: false,
    ...over,
  });
  it("says nothing on Pro", () => {
    expect(
      planLimitText(caps({ isPro: true, maxOwnedBoards: null })),
    ).toBeNull();
  });
  it("explains read-only Free workspaces", () => {
    expect(planLimitText(caps({}))).toMatch(/read-only/);
  });
  it("counts boards against a limit", () => {
    expect(
      planLimitText(
        caps({ ownedBoards: 1, maxOwnedBoards: 3, canCreateBoard: true }),
      ),
    ).toBe("1 of 3 boards used on the Free plan.");
  });
});
