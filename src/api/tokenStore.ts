import * as SecureStore from "expo-secure-store";

const KEY = "sketchflow.session";

/**
 * The session token lives in the iOS Keychain / Android Keystore. A copy is
 * kept in memory so every request doesn't read the keychain.
 */
let cached: string | null | undefined;

export async function loadToken(): Promise<string | null> {
  if (cached === undefined) {
    cached = await SecureStore.getItemAsync(KEY);
  }
  return cached;
}

export async function saveToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, token, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
  cached = token;
}

export async function clearToken(): Promise<void> {
  cached = null;
  await SecureStore.deleteItemAsync(KEY);
}

/** For tests: forget the in-memory copy. */
export function resetTokenCache(): void {
  cached = undefined;
}
