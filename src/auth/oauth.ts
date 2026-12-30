import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

import { apiBaseUrl, exchangeOAuthCode, type SignedIn } from "@/api";

export type OAuthProvider = "google" | "github";

export const providerName: Record<OAuthProvider, string> = {
  google: "Google",
  github: "GitHub",
};

/** A sign-in that came back from the browser with an error. */
export class OAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OAuthError";
  }
}

function toBase64Url(base64: string): string {
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A PKCE pair: a random verifier and its S256 challenge. */
export async function createPkcePair(): Promise<{
  verifier: string;
  challenge: string;
}> {
  const bytes = Crypto.getRandomBytes(32);
  const verifier = toBase64Url(btoa(String.fromCharCode(...bytes)));
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    verifier,
    {
      encoding: Crypto.CryptoEncoding.BASE64,
    },
  );
  return { verifier, challenge: toBase64Url(digest) };
}

/**
 * Where sign-in hands back to the app: sketchflow://auth in builds of the
 * app, an exp://.../--/auth URL in Expo Go. The API must list it in
 * MOBILE_AUTH_REDIRECT_URIS.
 */
export function oauthRedirectUri(): string {
  return Linking.createURL("auth");
}

/** The same wording as the web app's sign-in page. */
export function oauthErrorMessage(
  error: string,
  provider: OAuthProvider,
): string {
  const name = providerName[provider];
  switch (error) {
    case "not_configured":
      return `${name} sign-in is not configured. Please use email and password.`;
    case "account_exists":
      return "An account with this email already exists. Sign in with email and password.";
    case "invalid_state":
      return `${name} sign-in expired. Please try again.`;
    default:
      return `Could not sign in with ${name}. Please try again.`;
  }
}

/**
 * Signs in with Google or GitHub in the system browser. Resolves to null if
 * the person closes the browser or cancels.
 */
export async function signInWithProvider(
  provider: OAuthProvider,
  mode: "login" | "register",
): Promise<SignedIn | null> {
  const { verifier, challenge } = await createPkcePair();
  const redirectUri = oauthRedirectUri();
  const query = new URLSearchParams({
    mode,
    return_to: redirectUri,
    code_challenge: challenge,
  });
  const result = await WebBrowser.openAuthSessionAsync(
    `${apiBaseUrl()}/api/auth/${provider}/start?${query}`,
    redirectUri,
  );
  if (result.type !== "success") return null;

  const params = Linking.parse(result.url).queryParams ?? {};
  const error = typeof params.error === "string" ? params.error : null;
  if (error === "cancelled") return null;
  if (error) throw new OAuthError(oauthErrorMessage(error, provider));
  const code = typeof params.code === "string" ? params.code : null;
  if (!code) throw new OAuthError(oauthErrorMessage("failed", provider));
  return exchangeOAuthCode(code, verifier);
}
