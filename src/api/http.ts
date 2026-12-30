import { apiBaseUrl } from "./config";
import { loadToken } from "./tokenStore";

export const API_CONNECTION_ERROR_MESSAGE =
  "We couldn't connect to SketchFlow. Check your connection and try again.";

/** Machine-readable reasons the API attaches to some errors. */
export type ApiErrorCode =
  | "UPGRADE_REQUIRED"
  | "SEAT_SUSPENDED"
  | "BOARD_LOCKED_BY_PLAN"
  | "WORKSPACE_REQUIRED"
  | "WORKSPACE_PAYMENT_REQUIRED"
  | "AI_KEY_REQUIRED";

const ERROR_CODES: readonly ApiErrorCode[] = [
  "UPGRADE_REQUIRED",
  "SEAT_SUSPENDED",
  "BOARD_LOCKED_BY_PLAN",
  "WORKSPACE_REQUIRED",
  "WORKSPACE_PAYMENT_REQUIRED",
  "AI_KEY_REQUIRED",
];

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: ApiErrorCode,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Tells the API this is the app, so sign-in returns a token, not a cookie. */
export const CLIENT_HEADER = "x-sketchflow-client";
/** Which workspace a request is about. */
export const WORKSPACE_HEADER = "x-workspace-id";

let activeWorkspaceId: string | null = null;
export function setActiveWorkspaceId(id: string | null): void {
  activeWorkspaceId = id;
}

/** Called when the API says the session is gone (401), e.g. to sign out. */
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export type RequestOptions = Omit<RequestInit, "body"> & {
  /** Sent as JSON. */
  json?: unknown;
  /** Sign-in requests run before there is a token. */
  anonymous?: boolean;
};

/**
 * Calls the SketchFlow API at `/api{path}` and returns the parsed JSON.
 * Failures throw ApiError with the API's own message, written for users.
 */
export async function apiRequest<T = unknown>(
  path: string,
  { json, anonymous = false, headers, ...init }: RequestOptions = {},
): Promise<T> {
  const token = anonymous ? null : await loadToken();
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}/api${path}`, {
      ...init,
      // The app authenticates with its bearer token only.
      credentials: "omit",
      headers: {
        Accept: "application/json",
        [CLIENT_HEADER]: "mobile",
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(activeWorkspaceId ? { [WORKSPACE_HEADER]: activeWorkspaceId } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : undefined,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError(API_CONNECTION_ERROR_MESSAGE, 0);
  }

  if (response.status === 401 && token) onUnauthorized?.();
  if (response.ok && response.status === 204) return null as T;

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(
      "SketchFlow returned an unexpected response. Please try again.",
      response.status,
    );
  }
  if (!response.ok) {
    const record = (
      typeof body === "object" && body !== null ? body : {}
    ) as Record<string, unknown>;
    const message =
      typeof record.error === "string"
        ? record.error
        : "The request failed. Please try again.";
    const code = ERROR_CODES.find((known) => known === record.code);
    throw new ApiError(message, response.status, code);
  }
  return body as T;
}

/**
 * Text that is safe to show for a failed request. Connection failures and
 * server errors get the caller's neutral fallback; other errors carry a
 * message the API wrote for users.
 */
export function userFacingErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return API_CONNECTION_ERROR_MESSAGE;
    return error.status >= 500 ? fallback : error.message;
  }
  return fallback;
}

/**
 * Downloads a file the API serves, such as an image on a board, with the
 * same sign-in as apiRequest. Resolves to null when it isn't there.
 */
export async function apiBytes(
  path: string,
  signal?: AbortSignal,
): Promise<Uint8Array | null> {
  const token = await loadToken();
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}/api${path}`, {
      signal,
      credentials: "omit",
      headers: {
        [CLIENT_HEADER]: "mobile",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(activeWorkspaceId ? { [WORKSPACE_HEADER]: activeWorkspaceId } : {}),
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError(API_CONNECTION_ERROR_MESSAGE, 0);
  }
  if (response.status === 401 && token) onUnauthorized?.();
  if (!response.ok) return null;
  return new Uint8Array(await response.arrayBuffer());
}
