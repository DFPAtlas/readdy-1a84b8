import type { WeddingRole } from "./weddingRole.ts";

const INVITATION_SENDER_ROLES: readonly WeddingRole[] = ["owner", "partner", "planner"];

export function canSendInvitation(role: unknown): role is WeddingRole {
  return INVITATION_SENDER_ROLES.some((allowed) => allowed === role);
}

export function invitationTargetIds(action: unknown, invitationId: unknown, invitationIds: unknown): string[] {
  if (action === "send_bulk") {
    return Array.isArray(invitationIds) && invitationIds.every(isInvitationId) ? invitationIds : [];
  }

  if (action === "check_delivery" || action === "send_individual" || action === "resend" || action === "generate_token") {
    return isInvitationId(invitationId) ? [invitationId] : [];
  }

  return [];
}

function isInvitationId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}
