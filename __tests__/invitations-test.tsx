import { fireEvent, render, screen } from "@testing-library/react-native";

import * as api from "@/api";
import { InvitationList, WorkspaceProvider } from "@/workspace";

jest.mock("@/api", () => ({
  ...jest.requireActual("@/api"),
  getDashboard: jest.fn(),
  activateWorkspace: jest.fn(() => Promise.resolve()),
  listMyInvitations: jest.fn(),
  acceptMyInvitation: jest.fn(),
  resendMyInvitation: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;

const invitation: api.PendingInvitation = {
  id: "i1",
  workspaceName: "Acme Design",
  inviterName: "Grace",
  role: "MEMBER",
  expiresAt: "2027-01-05T00:00:00Z",
};

beforeEach(() => {
  jest.clearAllMocks();
  mocked.listMyInvitations.mockResolvedValue([invitation]);
  // The board list isn't under test; a failed load is handled.
  mocked.getDashboard.mockRejectedValue(new api.ApiError("offline", 0));
});

async function renderList(onJoined = jest.fn()) {
  await render(
    <WorkspaceProvider>
      <InvitationList title="Invitations" onJoined={onJoined} />
    </WorkspaceProvider>,
  );
  return onJoined;
}

it("joins and switches to the workspace", async () => {
  mocked.acceptMyInvitation.mockResolvedValue("w2");
  const onJoined = await renderList();
  expect(await screen.findByText("Grace invited you as a member")).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Join Acme Design" }),
  );
  expect(mocked.acceptMyInvitation).toHaveBeenCalledWith("i1");
  expect(mocked.activateWorkspace).toHaveBeenCalledWith("w2");
  expect(onJoined).toHaveBeenCalled();
});

it("offers the invitation email when the account's email isn't verified", async () => {
  mocked.acceptMyInvitation.mockRejectedValue(
    new api.ApiError("Open the invitation email to join this workspace.", 403),
  );
  mocked.resendMyInvitation.mockResolvedValue();
  await renderList();
  await fireEvent.press(
    await screen.findByRole("button", { name: "Join Acme Design" }),
  );
  expect(
    screen.getByText("Open the invitation email to join this workspace."),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Email me the link" }),
  );
  expect(mocked.resendMyInvitation).toHaveBeenCalledWith("i1");
  expect(screen.getByText(/We sent you a new invitation email/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Email sent" })).toBeDisabled();
});

it("shows nothing without invitations unless asked to", async () => {
  mocked.listMyInvitations.mockResolvedValue([]);
  await renderList();
  expect(screen.queryByText("Invitations")).toBeNull();
});
