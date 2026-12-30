import * as SecureStore from "expo-secure-store";
import { render, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

import { ApiError } from "@/api";
import { loadToken, resetTokenCache, saveToken } from "@/api/tokenStore";
import { SessionProvider, useSession } from "@/auth";

const mockGetSession = jest.fn();
jest.mock("@/api/auth", () => ({
  ...jest.requireActual("@/api/auth"),
  getSession: () => mockGetSession(),
}));

const ada = {
  id: "u1",
  name: "Ada",
  email: "ada@example.com",
  image: null,
  plan: "free",
  hasPassword: true,
};

function Probe() {
  const { session } = useSession();
  return (
    <Text>
      {session.status === "signedIn"
        ? `in:${session.user.email}`
        : session.status}
    </Text>
  );
}

async function renderSession() {
  await render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
}

beforeEach(() => {
  // The in-memory mock in __mocks__/expo-secure-store.ts.
  (SecureStore as unknown as { __reset: () => void }).__reset();
  resetTokenCache();
  mockGetSession.mockReset();
});

describe("SessionProvider", () => {
  it("is signed out without a saved token", async () => {
    await renderSession();
    await waitFor(() => expect(screen.getByText("signedOut")).toBeTruthy());
    expect(mockGetSession).not.toHaveBeenCalled();
  });

  it("restores the user for a saved token", async () => {
    await saveToken("a.b.c");
    mockGetSession.mockResolvedValue(ada);
    await renderSession();
    await waitFor(() =>
      expect(screen.getByText("in:ada@example.com")).toBeTruthy(),
    );
  });

  it("signs out and forgets a token the API no longer accepts", async () => {
    await saveToken("a.b.c");
    mockGetSession.mockResolvedValue(null);
    await renderSession();
    await waitFor(() => expect(screen.getByText("signedOut")).toBeTruthy());
    resetTokenCache();
    await expect(loadToken()).resolves.toBeNull();
  });

  it("opens with the last known user when offline", async () => {
    await saveToken("a.b.c");
    await SecureStore.setItemAsync("sketchflow.user", JSON.stringify(ada));
    mockGetSession.mockRejectedValue(new ApiError("offline", 0));
    await renderSession();
    await waitFor(() =>
      expect(screen.getByText("in:ada@example.com")).toBeTruthy(),
    );
  });
});
