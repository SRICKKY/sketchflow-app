import { isSignInReturn, redirectSystemPath } from "@/app/+native-intent";

describe("sign-in return links", () => {
  it.each([
    "sketchflow://auth?code=abc",
    "sketchflow://auth",
    "/auth?error=cancelled",
    "/--/auth?code=abc",
  ])("sends %s home", (path) => {
    expect(isSignInReturn(path)).toBe(true);
    expect(redirectSystemPath({ path, initial: false })).toBe("/");
  });

  it.each(["/", "/sign-in", "sketchflow://board/123", "/author"])(
    "leaves %s alone",
    (path) => {
      expect(redirectSystemPath({ path, initial: true })).toBe(path);
    },
  );
});
