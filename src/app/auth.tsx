import { Redirect } from "expo-router";

/**
 * Google/GitHub sign-in ends at sketchflow://auth. The auth session in the
 * sign-in screen reads that link; if the router opens it as well, go home.
 */
export default function AuthReturn() {
  return <Redirect href="/" />;
}
