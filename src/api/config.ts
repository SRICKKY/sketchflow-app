import { Platform } from "react-native";

const PRODUCTION_API_URL = "https://backend.sketchflow.online";

/**
 * Where the SketchFlow API is. EXPO_PUBLIC_API_URL wins (set it to reach a
 * backend from a real phone). In development the local Docker backend listens
 * on the Mac's localhost, which the Android emulator reaches as 10.0.2.2.
 */
export function apiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (!__DEV__) return PRODUCTION_API_URL;
  return Platform.OS === "android"
    ? "http://10.0.2.2:8080"
    : "http://localhost:8080";
}
