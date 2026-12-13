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


// Only configure a lookup key for a dedicated Vowora Resend account.
// Never fall back to the sending key or use a shared account's full-access key.
export async function lookupInvitationDelivery(
  emailId: string,
  weddingId: string,
  lookupKey: string | undefined,
  request: (url: string, options: RequestInit) => Promise<Response> = fetch,
) {
  const key = lookupKey?.trim();
  if (!key) return { reason: 'tracking_unavailable' } as const;
  try {
    const response = await request('https://api.resend.com/emails/' + encodeURIComponent(emailId), {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
    if (response.status === 401 || response.status === 403)
      return { reason: 'tracking_unavailable' } as const;
    if (!response.ok) return { reason: 'retry_later' } as const;
    return { event: directDeliveryEvent(await response.json(), emailId, weddingId) } as const;
  } catch {
    return { reason: 'retry_later' } as const;
  }
}
