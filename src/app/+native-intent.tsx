/**
 * Google/GitHub sign-in ends at sketchflow://auth?code=... The sign-in
 * screen's auth session reads that link itself; if the system also hands it
 * to the router, send it home instead of to a screen that doesn't exist.
 */
export function isSignInReturn(path: string): boolean {
  try {
    const url = new URL(path, "sketchflow://app");
    const route =
      url.protocol === "sketchflow:" && url.hostname !== "app"
        ? url.hostname
        : url.pathname;
    return route.replace(/^\/+|\/+$/g, "").replace(/^--\//, "") === "auth";
  } catch {
    return false;
  }
}

export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  return isSignInReturn(path) ? "/" : path;
}
