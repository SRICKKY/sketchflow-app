import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";

import { ApiError } from "@/api";
import SignIn from "@/app/sign-in";

const mockSignIn = jest.fn();
const mockCompleteSignIn = jest.fn();

jest.mock("@/api/auth", () => ({
  ...jest.requireActual("@/api/auth"),
  signIn: (...args: unknown[]) => mockSignIn(...args),
}));
jest.mock("@/auth/SessionProvider", () => ({
  useSession: () => ({ completeSignIn: mockCompleteSignIn }),
}));
jest.mock("expo-router", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    Link: ({ children }: { children: unknown }) => <Text>{children}</Text>,
  };
});

beforeEach(() => {
  mockSignIn.mockReset();
  mockCompleteSignIn.mockReset();
});

async function fillAndSubmit(email: string, password: string) {
  await fireEvent.changeText(screen.getByLabelText("Email"), email);
  await fireEvent.changeText(screen.getByLabelText("Password"), password);
  await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
}

describe("Sign in", () => {
  it("asks for an email and password before sending", async () => {
    await render(<SignIn />);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(screen.getByText("Enter your password.")).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it("clears a field's error once it is edited", async () => {
    await render(<SignIn />);
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Email"),
      "ada@example.com",
    );
    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    expect(screen.getByText("Enter your password.")).toBeTruthy();
  });

  it("signs in and keeps the session", async () => {
    const signedIn = { user: { id: "u1" }, token: "a.b.c" };
    mockSignIn.mockResolvedValue(signedIn);
    await render(<SignIn />);
    await fillAndSubmit(" ada@example.com ", "correct horse");
    await waitFor(() =>
      expect(mockCompleteSignIn).toHaveBeenCalledWith(signedIn),
    );
    expect(mockSignIn).toHaveBeenCalledWith("ada@example.com", "correct horse");
  });

  it("shows the API's message when sign-in fails", async () => {
    mockSignIn.mockRejectedValue(
      new ApiError("Invalid email or password.", 401),
    );
    await render(<SignIn />);
    await fillAndSubmit("ada@example.com", "wrong");
    await waitFor(() =>
      expect(screen.getByText("Invalid email or password.")).toBeTruthy(),
    );
    expect(mockCompleteSignIn).not.toHaveBeenCalled();
  });
});
