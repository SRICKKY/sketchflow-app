import { ApiError, apiRequest } from "./http";

/** The signed-in person, as GET /api/auth/session returns them. */
export type User = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  plan: string;
  hasPassword: boolean;
};

function isUser(value: unknown): value is User {
  if (typeof value !== "object" || value === null) return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user.id === "string" &&
    typeof user.email === "string" &&
    typeof user.plan === "string" &&
    typeof user.hasPassword === "boolean" &&
    (user.name === null || typeof user.name === "string") &&
    (user.image === null || typeof user.image === "string")
  );
}

const invalid = () =>
  new ApiError(
    "SketchFlow returned an invalid session. Please try again.",
    502,
  );

/** A signed-in user and the session token to keep. */
export type SignedIn = { user: User; token: string };

function readSignedIn(body: unknown): SignedIn {
  const record = (body ?? {}) as Record<string, unknown>;
  if (!isUser(record.user) || typeof record.token !== "string") throw invalid();
  return { user: record.user, token: record.token };
}

/** The current user for the stored token, or null if it no longer works. */
export async function getSession(): Promise<User | null> {
  const body = await apiRequest<{ user?: unknown }>("/auth/session");
  if (body?.user === null) return null;
  if (!isUser(body?.user)) throw invalid();
  return body.user;
}

export async function signIn(
  email: string,
  password: string,
): Promise<SignedIn> {
  return readSignedIn(
    await apiRequest("/auth/login", {
      method: "POST",
      json: { email, password },
      anonymous: true,
    }),
  );
}

export async function register(input: {
  name?: string;
  email: string;
  password: string;
}): Promise<SignedIn> {
  return readSignedIn(
    await apiRequest("/auth/register", {
      method: "POST",
      json: input,
      anonymous: true,
    }),
  );
}

/** Emails a reset link. Succeeds whether or not the email has an account. */
export async function requestPasswordReset(email: string): Promise<void> {
  await apiRequest("/auth/password-reset/request", {
    method: "POST",
    json: { email },
    anonymous: true,
  });
}

/** Swaps the one-time code from a Google/GitHub sign-in for a session. */
export async function exchangeOAuthCode(
  code: string,
  codeVerifier: string,
): Promise<SignedIn> {
  return readSignedIn(
    await apiRequest("/auth/mobile/exchange", {
      method: "POST",
      json: { code, codeVerifier },
      anonymous: true,
    }),
  );
}
