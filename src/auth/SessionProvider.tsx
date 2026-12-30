import * as SecureStore from "expo-secure-store";
import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ApiError,
  getSession,
  setUnauthorizedHandler,
  type SignedIn,
  type User,
} from "@/api";
import { clearToken, loadToken, saveToken } from "@/api/tokenStore";

const USER_KEY = "sketchflow.user";

export type Session =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; user: User };

type SessionContextValue = {
  session: Session;
  /** Keeps the token and user from a successful sign-in. */
  completeSignIn: (signedIn: SignedIn) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const value = use(SessionContext);
  if (!value)
    throw new Error("useSession must be used inside <SessionProvider>");
  return value;
}

/** The signed-in user. Only for screens behind the signed-in guard. */
export function useUser(): User {
  const { session } = useSession();
  if (session.status !== "signedIn") throw new Error("No one is signed in");
  return session.user;
}

async function readCachedUser(): Promise<User | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

/**
 * Restores the session when the app opens: the stored token is checked
 * with the API. Offline, the last known user is used so the app still
 * opens; the next request that reaches the API re-checks the token.
 */
export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session>({ status: "loading" });

  const signOut = useCallback(async () => {
    await clearToken();
    await SecureStore.deleteItemAsync(USER_KEY);
    setSession({ status: "signedOut" });
  }, []);

  const completeSignIn = useCallback(async ({ user, token }: SignedIn) => {
    await saveToken(token);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
    setSession({ status: "signedIn", user });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void signOut();
    });
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await loadToken();
      if (!token) {
        if (!cancelled) setSession({ status: "signedOut" });
        return;
      }
      try {
        const user = await getSession();
        if (cancelled) return;
        if (user) {
          await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
          setSession({ status: "signedIn", user });
        } else {
          await signOut();
        }
      } catch (error) {
        if (cancelled) return;
        const cached = await readCachedUser();
        const offline = error instanceof ApiError && error.status === 0;
        if (offline && cached) {
          setSession({ status: "signedIn", user: cached });
        } else {
          await signOut();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [signOut]);

  const value = useMemo(
    () => ({ session, completeSignIn, signOut }),
    [session, completeSignIn, signOut],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}
