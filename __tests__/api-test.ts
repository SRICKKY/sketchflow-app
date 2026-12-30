import * as SecureStore from "expo-secure-store";
import {
  ApiError,
  apiRequest,
  getSession,
  setUnauthorizedHandler,
  signIn,
  userFacingErrorMessage,
} from "@/api";
import { resetTokenCache, saveToken } from "@/api/tokenStore";

const user = {
  id: "u1",
  name: "Ada",
  email: "ada@example.com",
  image: null,
  plan: "free",
  hasPassword: true,
};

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
  // The in-memory mock in __mocks__/expo-secure-store.ts.
  (SecureStore as unknown as { __reset: () => void }).__reset();
  resetTokenCache();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  setUnauthorizedHandler(null);
});

function lastRequest() {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  return { url: url as string, init: init as RequestInit };
}

describe("apiRequest", () => {
  it("sends the mobile client header and the stored bearer token", async () => {
    await saveToken("a.b.c");
    fetchMock.mockReturnValue(reply(200, { ok: true }));

    await apiRequest("/boards");

    const { url, init } = lastRequest();
    expect(url).toBe("http://localhost:8080/api/boards");
    expect(init.credentials).toBe("omit");
    expect(init.headers).toMatchObject({
      "x-sketchflow-client": "mobile",
      Authorization: "Bearer a.b.c",
    });
  });

  it("leaves the token off sign-in requests", async () => {
    await saveToken("a.b.c");
    fetchMock.mockReturnValue(reply(200, { user, token: "x.y.z" }));

    await signIn("ada@example.com", "correct horse");

    const headers = lastRequest().init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
    expect(JSON.parse(lastRequest().init.body as string)).toEqual({
      email: "ada@example.com",
      password: "correct horse",
    });
  });

  it("throws the API's own message and code", async () => {
    fetchMock.mockReturnValue(
      reply(403, {
        error: "This board is locked.",
        code: "BOARD_LOCKED_BY_PLAN",
      }),
    );
    await expect(apiRequest("/boards/1")).rejects.toMatchObject({
      message: "This board is locked.",
      status: 403,
      code: "BOARD_LOCKED_BY_PLAN",
    });
  });

  it("reports a connection failure in plain words", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));
    const error = (await apiRequest("/boards").catch(
      (e: unknown) => e,
    )) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(userFacingErrorMessage(error, "fallback")).toMatch(
      /couldn't connect/,
    );
  });

  it("calls the unauthorized handler when a stored token stops working", async () => {
    await saveToken("a.b.c");
    const handler = jest.fn();
    setUnauthorizedHandler(handler);
    fetchMock.mockReturnValue(reply(401, { error: "Sign in to continue." }));

    await expect(apiRequest("/boards")).rejects.toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe("auth", () => {
  it("returns null when the session is gone", async () => {
    fetchMock.mockReturnValue(reply(200, { user: null }));
    await expect(getSession()).resolves.toBeNull();
  });

  it("rejects a sign-in reply without a token", async () => {
    fetchMock.mockReturnValue(reply(200, { user }));
    await expect(signIn("ada@example.com", "pw")).rejects.toMatchObject({
      status: 502,
    });
  });

  it("hides server errors behind the fallback", () => {
    expect(
      userFacingErrorMessage(new ApiError("stack trace", 500), "Try again."),
    ).toBe("Try again.");
    expect(
      userFacingErrorMessage(
        new ApiError("Invalid email or password.", 401),
        "x",
      ),
    ).toBe("Invalid email or password.");
  });
});
