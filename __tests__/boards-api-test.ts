import * as SecureStore from "expo-secure-store";
import {
  ApiError,
  boardIdFromHref,
  createBoard,
  listBoards,
  listMyInvitations,
  listNotifications,
  setActiveWorkspaceId,
  setFavorite,
} from "@/api";
import { resetTokenCache } from "@/api/tokenStore";

function reply(status: number, body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

const fetchMock = jest.fn();

beforeEach(() => {
  (SecureStore as unknown as { __reset: () => void }).__reset();
  resetTokenCache();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  setActiveWorkspaceId(null);
});

function lastRequest() {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  return { url: url as string, init: init as RequestInit };
}

const board = {
  id: "b1",
  name: "Roadmap",
  ownerId: "u1",
  ownerName: "Ada",
  workspaceId: "w1",
  role: "OWNER",
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-02T00:00:00Z",
  elementCount: 4,
};

describe("listBoards", () => {
  it("sends scope, search and cursor, and fills in missing flags", async () => {
    fetchMock.mockReturnValue(reply(200, { items: [board], nextCursor: "c2" }));
    setActiveWorkspaceId("w1");
    const page = await listBoards({
      scope: "favorites",
      query: "  road ",
      cursor: "c1",
    });
    const { url, init } = lastRequest();
    expect(url).toContain(
      "/api/boards?scope=favorites&limit=20&q=road&cursor=c1",
    );
    expect((init.headers as Record<string, string>)["x-workspace-id"]).toBe(
      "w1",
    );
    expect(page.nextCursor).toBe("c2");
    expect(page.items[0]).toMatchObject({ isFavorite: false, locked: false });
  });

  it("rejects a response without items", async () => {
    fetchMock.mockReturnValue(reply(200, { boards: [] }));
    await expect(listBoards({ scope: "owned" })).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});

describe("createBoard", () => {
  it("sends {} for the default name", async () => {
    fetchMock.mockReturnValue(reply(201, board));
    await createBoard("   ");
    expect(lastRequest().init.body).toBe("{}");
  });

  it("passes on the plan limit error", async () => {
    fetchMock.mockReturnValue(
      reply(402, {
        error: "Free workspaces can have 3 boards.",
        code: "UPGRADE_REQUIRED",
      }),
    );
    await expect(createBoard("Fourth")).rejects.toMatchObject({
      status: 402,
      code: "UPGRADE_REQUIRED",
      message: "Free workspaces can have 3 boards.",
    });
  });
});

it("stars with PUT and unstars with DELETE", async () => {
  fetchMock.mockImplementation(() => reply(200, { success: true }));
  await setFavorite("b1", true);
  expect(lastRequest().init.method).toBe("PUT");
  await setFavorite("b1", false);
  expect(lastRequest().init.method).toBe("DELETE");
  expect(lastRequest().url).toContain("/api/boards/b1/favorite");
});

it("lists pending invitations", async () => {
  fetchMock.mockReturnValue(
    reply(200, [
      {
        id: "i1",
        workspaceName: "Acme",
        inviterName: null,
        role: "MEMBER",
        expiresAt: "2027-01-05T00:00:00Z",
      },
    ]),
  );
  const invitations = await listMyInvitations();
  expect(invitations).toEqual([
    expect.objectContaining({ id: "i1", workspaceName: "Acme" }),
  ]);
});

it("lists notifications", async () => {
  fetchMock.mockReturnValue(
    reply(200, {
      items: [
        {
          id: "n1",
          type: "BOARD_SHARED",
          message: "Ada shared Roadmap with you",
          href: "/board/b1",
          createdAt: "2026-12-02T00:00:00Z",
        },
      ],
      nextCursor: null,
      unreadCount: 1,
      readAllBefore: "n1",
    }),
  );
  const page = await listNotifications();
  expect(page.items[0].readAt).toBeNull();
  expect(page.unreadCount).toBe(1);
});

it.each([
  ["/board/b-1", "b-1"],
  ["/board/b1?comment=c1", "b1"],
  ["/dashboard", null],
])("boardIdFromHref(%s)", (href, id) => {
  expect(boardIdFromHref(href)).toBe(id);
});
