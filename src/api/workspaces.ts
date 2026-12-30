import { apiRequest } from "./http";
import { invalidResponse, isRecord } from "./parse";

export type WorkspaceRole = "OWNER" | "ADMIN" | "MEMBER" | "GUEST";

/** One workspace in the switcher. */
export type WorkspaceSummary = {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  seatStatus: "ACTIVE" | "SUSPENDED_BY_PLAN";
  isPersonal: boolean;
  planTier: "FREE" | "PRO";
  isPro: boolean;
};

/** An open invitation sent to the signed-in user's email. */
export type PendingInvitation = {
  id: string;
  workspaceName: string;
  inviterName: string | null;
  role: WorkspaceRole;
  expiresAt: string;
};

/** Remembers the workspace as the one the user last opened. */
export async function activateWorkspace(id: string): Promise<void> {
  await apiRequest(`/workspaces/${encodeURIComponent(id)}/activate`, {
    method: "POST",
  });
}

export async function listMyInvitations(
  signal?: AbortSignal,
): Promise<PendingInvitation[]> {
  const body = await apiRequest<unknown>("/me/invitations", { signal });
  if (!Array.isArray(body)) throw invalidResponse("workspace");
  return body.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.workspaceName !== "string"
    ) {
      throw invalidResponse("workspace");
    }
    return {
      id: item.id,
      workspaceName: item.workspaceName,
      inviterName:
        typeof item.inviterName === "string" ? item.inviterName : null,
      role: item.role as WorkspaceRole,
      expiresAt: String(item.expiresAt),
    };
  });
}

/** Joins the invitation's workspace; returns the workspace's id. */
export async function acceptMyInvitation(id: string): Promise<string> {
  const body = await apiRequest<unknown>(
    `/me/invitations/${encodeURIComponent(id)}/accept`,
    { method: "POST" },
  );
  if (!isRecord(body) || typeof body.id !== "string") {
    throw invalidResponse("workspace");
  }
  return body.id;
}

/** Emails one of the user's invitations to them again, with a new link. */
export async function resendMyInvitation(id: string): Promise<void> {
  await apiRequest(`/me/invitations/${encodeURIComponent(id)}/resend`, {
    method: "POST",
  });
}
