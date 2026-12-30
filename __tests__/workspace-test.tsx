import { act, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import * as api from "@/api";
import { useWorkspace, WorkspaceProvider } from "@/workspace";

jest.mock("@/api", () => ({
  ...jest.requireActual("@/api"),
  getDashboard: jest.fn(),
  activateWorkspace: jest.fn(),
  setActiveWorkspaceId: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;

const dashboard = (id: string, name: string): api.Dashboard => ({
  capabilities: {
    isPro: false,
    ownedBoards: 1,
    maxOwnedBoards: 3,
    canCreateBoard: true,
  },
  activeWorkspace: {
    id,
    name,
    isPersonal: true,
    planTier: "FREE",
    role: "OWNER",
  },
  workspaces: [],
  counts: { favorites: 0, trash: 0 },
});

let ctx: ReturnType<typeof useWorkspace>;
function Probe() {
  ctx = useWorkspace();
  return <Text>{ctx.dashboard?.activeWorkspace.name ?? ctx.error ?? "…"}</Text>;
}

beforeEach(() => jest.clearAllMocks());

it("loads the dashboard and sends its workspace on later requests", async () => {
  mocked.getDashboard.mockResolvedValue(dashboard("w1", "Ada's workspace"));
  await render(
    <WorkspaceProvider>
      <Probe />
    </WorkspaceProvider>,
  );
  expect(await screen.findByText("Ada's workspace")).toBeTruthy();
  expect(mocked.setActiveWorkspaceId).toHaveBeenLastCalledWith("w1");
});

it("switches workspace", async () => {
  mocked.getDashboard.mockResolvedValueOnce(dashboard("w1", "Mine"));
  await render(
    <WorkspaceProvider>
      <Probe />
    </WorkspaceProvider>,
  );
  await screen.findByText("Mine");
  mocked.getDashboard.mockResolvedValueOnce(dashboard("w2", "Acme"));
  mocked.activateWorkspace.mockResolvedValue();
  await act(() => ctx.switchWorkspace("w2"));
  expect(mocked.setActiveWorkspaceId).toHaveBeenCalledWith("w2");
  expect(mocked.activateWorkspace).toHaveBeenCalledWith("w2");
  expect(screen.getByText("Acme")).toBeTruthy();
});

it("shows a message when loading fails", async () => {
  mocked.getDashboard.mockRejectedValue(new api.ApiError("x", 0));
  await render(
    <WorkspaceProvider>
      <Probe />
    </WorkspaceProvider>,
  );
  expect(
    await screen.findByText(api.API_CONNECTION_ERROR_MESSAGE),
  ).toBeTruthy();
});

it("knows when the account has no workspace", async () => {
  mocked.getDashboard.mockRejectedValue(
    new api.ApiError(
      "Create a workspace to save boards to your account.",
      409,
      "WORKSPACE_REQUIRED",
    ),
  );
  function NeedsProbe() {
    const { needsWorkspace, error } = useWorkspace();
    return <Text>{needsWorkspace ? "needs workspace" : (error ?? "…")}</Text>;
  }
  await render(
    <WorkspaceProvider>
      <NeedsProbe />
    </WorkspaceProvider>,
  );
  expect(await screen.findByText("needs workspace")).toBeTruthy();
  expect(mocked.setActiveWorkspaceId).toHaveBeenLastCalledWith(null);
});
