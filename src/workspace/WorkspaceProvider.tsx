import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  activateWorkspace,
  ApiError,
  type Dashboard,
  getDashboard,
  setActiveWorkspaceId,
  userFacingErrorMessage,
} from "@/api";

type WorkspaceContext = {
  /** Null until the first load finishes, and while the user has no workspace. */
  dashboard: Dashboard | null;
  /** The user belongs to no workspace, so there are no boards to show. */
  needsWorkspace: boolean;
  /** Set when the dashboard couldn't be loaded. */
  error: string | null;
  /** Reloads plan limits, counts and the workspace list. */
  refresh: () => Promise<void>;
  /** Makes another workspace the active one, as the web app's switcher does. */
  switchWorkspace: (id: string) => Promise<void>;
};

type Loaded =
  | { kind: "dashboard"; dashboard: Dashboard }
  | { kind: "none" }
  | { kind: "error"; error: string };

const Context = createContext<WorkspaceContext | null>(null);

const LOAD_ERROR = "We couldn't load your workspace. Please try again.";

async function loadDashboard(): Promise<Loaded> {
  try {
    const dashboard = await getDashboard();
    setActiveWorkspaceId(dashboard.activeWorkspace.id);
    return { kind: "dashboard", dashboard };
  } catch (caught) {
    if (caught instanceof ApiError && caught.code === "WORKSPACE_REQUIRED") {
      setActiveWorkspaceId(null);
      return { kind: "none" };
    }
    return { kind: "error", error: userFacingErrorMessage(caught, LOAD_ERROR) };
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [needsWorkspace, setNeedsWorkspace] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((result: Loaded) => {
    // A failed refresh keeps the dashboard already shown.
    if (result.kind !== "error") {
      setDashboard(result.kind === "dashboard" ? result.dashboard : null);
      setNeedsWorkspace(result.kind === "none");
    }
    setError(result.kind === "error" ? result.error : null);
  }, []);

  const refresh = useCallback(async () => {
    apply(await loadDashboard());
  }, [apply]);

  const switchWorkspace = useCallback(
    async (id: string) => {
      setActiveWorkspaceId(id);
      // The header already picks the workspace; this only makes the web
      // app open it next time too, so a failure here doesn't matter.
      await activateWorkspace(id).catch(() => undefined);
      await refresh();
    },
    [refresh],
  );

  useEffect(() => {
    let cancelled = false;
    void loadDashboard().then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
      setActiveWorkspaceId(null);
    };
  }, [apply]);

  const value = useMemo(
    () => ({ dashboard, needsWorkspace, error, refresh, switchWorkspace }),
    [dashboard, needsWorkspace, error, refresh, switchWorkspace],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useWorkspace(): WorkspaceContext {
  const value = useContext(Context);
  if (!value) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider.");
  }
  return value;
}
