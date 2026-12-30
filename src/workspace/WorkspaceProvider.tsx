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
  type Dashboard,
  getDashboard,
  setActiveWorkspaceId,
  userFacingErrorMessage,
} from "@/api";

type WorkspaceContext = {
  /** Null until the first load finishes. */
  dashboard: Dashboard | null;
  /** Set when the dashboard couldn't be loaded. */
  error: string | null;
  /** Reloads plan limits, counts and the workspace list. */
  refresh: () => Promise<void>;
  /** Makes another workspace the active one, as the web app's switcher does. */
  switchWorkspace: (id: string) => Promise<void>;
};

const Context = createContext<WorkspaceContext | null>(null);

const LOAD_ERROR = "We couldn't load your workspace. Please try again.";

async function loadDashboard(): Promise<
  { dashboard: Dashboard } | { error: string }
> {
  try {
    const dashboard = await getDashboard();
    setActiveWorkspaceId(dashboard.activeWorkspace.id);
    return { dashboard };
  } catch (caught) {
    return { error: userFacingErrorMessage(caught, LOAD_ERROR) };
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const result = await loadDashboard();
    if ("dashboard" in result) setDashboard(result.dashboard);
    setError("error" in result ? result.error : null);
  }, []);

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
      if (cancelled) return;
      if ("dashboard" in result) setDashboard(result.dashboard);
      setError("error" in result ? result.error : null);
    });
    return () => {
      cancelled = true;
      setActiveWorkspaceId(null);
    };
  }, []);

  const value = useMemo(
    () => ({ dashboard, error, refresh, switchWorkspace }),
    [dashboard, error, refresh, switchWorkspace],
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
