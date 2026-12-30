/// <reference types="node" />
// Node's crypto, as reference and as a stand-in for the native module.
const { createHash } = require("crypto") as typeof import("crypto");

import { createPkcePair, OAuthError, signInWithProvider } from "@/auth/oauth";

const mockOpenAuthSession = jest.fn();
const mockExchange = jest.fn();

jest.mock("expo-web-browser", () => ({
  openAuthSessionAsync: (...args: unknown[]) => mockOpenAuthSession(...args),
}));
jest.mock("expo-linking", () => ({
  createURL: (path: string) => `sketchflow://${path}`,
  parse: (url: string) => {
    const parsed = new URL(url);
    return { queryParams: Object.fromEntries(parsed.searchParams) };
  },
}));
jest.mock("expo-crypto", () => {
  const nodeCrypto = require("crypto") as typeof import("crypto");
  return {
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    CryptoEncoding: { BASE64: "base64" },
    getRandomBytes: (n: number) => new Uint8Array(nodeCrypto.randomBytes(n)),
    digestStringAsync: async (_algorithm: string, data: string) =>
      nodeCrypto.createHash("sha256").update(data).digest("base64"),
  };
});
jest.mock("@/api/auth", () => ({
  ...jest.requireActual("@/api/auth"),
  exchangeOAuthCode: (...args: unknown[]) => mockExchange(...args),
}));

beforeEach(() => {
  mockOpenAuthSession.mockReset();
  mockExchange.mockReset();
});

describe("createPkcePair", () => {
  it("makes a base64url verifier and its S256 challenge", async () => {
    const { verifier, challenge } = await createPkcePair();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(challenge).toBe(
      createHash("sha256").update(verifier).digest("base64url"),
    );
  });
});

describe("signInWithProvider", () => {
  it("opens the API's start URL and swaps the returned code", async () => {
    mockOpenAuthSession.mockResolvedValue({
      type: "success",
      url: "sketchflow://auth?code=one-time",
    });
    const signedIn = { user: { id: "u1" }, token: "a.b.c" };
    mockExchange.mockResolvedValue(signedIn);

    await expect(signInWithProvider("github", "login")).resolves.toBe(signedIn);

    const [startUrl, redirect] = mockOpenAuthSession.mock.calls[0];
    const url = new URL(startUrl);
    expect(url.origin + url.pathname).toBe(
      "http://localhost:8080/api/auth/github/start",
    );
    expect(url.searchParams.get("return_to")).toBe("sketchflow://auth");
    expect(url.searchParams.get("mode")).toBe("login");
    expect(redirect).toBe("sketchflow://auth");

    const [code, verifier] = mockExchange.mock.calls[0];
    expect(code).toBe("one-time");
    expect(url.searchParams.get("code_challenge")).toBe(
      createHash("sha256").update(verifier).digest("base64url"),
    );
  });

  it("resolves to null when the browser is closed or sign-in is cancelled", async () => {
    mockOpenAuthSession.mockResolvedValueOnce({ type: "cancel" });
    await expect(signInWithProvider("google", "login")).resolves.toBeNull();

    mockOpenAuthSession.mockResolvedValueOnce({
      type: "success",
      url: "sketchflow://auth?error=cancelled&provider=google",
    });
    await expect(signInWithProvider("google", "login")).resolves.toBeNull();
    expect(mockExchange).not.toHaveBeenCalled();
  });

  it("explains an error in the web app's words", async () => {
    mockOpenAuthSession.mockResolvedValue({
      type: "success",
      url: "sketchflow://auth?error=account_exists&provider=google",
    });
    const error = await signInWithProvider("google", "register").catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(OAuthError);
    expect((error as Error).message).toBe(
      "An account with this email already exists. Sign in with email and password.",
    );
  });
});
