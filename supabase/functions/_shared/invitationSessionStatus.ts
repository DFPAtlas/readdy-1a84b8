/** Keep existing draft/ready invitation preview behavior, deny terminal and unknown states. */
export function isInvitationSessionAllowed(status: unknown): boolean {
  return status === 'draft' || status === 'ready' || status === 'sent';
}
