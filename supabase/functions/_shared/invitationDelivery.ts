// Only accept an exact match to a server-issued direct invitation in this wedding.
// Never expose the provider response (which can include the private invitation URL).
export function directDeliveryEvent(raw: unknown, emailId: string, weddingId: string): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const message = raw as { id?: string; tags?: unknown; last_event?: string };
  if (message.id !== emailId || !Array.isArray(message.tags)) return null;
  const tagged = (name: string, value: string) =>
    Array.isArray(message.tags) && message.tags.some(tag => tag?.name === name && tag.value === value);
  if (!tagged('type', 'wedding_invitation') || !tagged('wedding_id', weddingId)) return null;
  switch (message.last_event) {
    case 'delivered':
    case 'opened':
    case 'clicked':
      return 'email.delivered';
    case 'bounced':
    case 'complained':
    case 'failed':
      return 'email.' + message.last_event;
    default:
      return null;
  }
}
