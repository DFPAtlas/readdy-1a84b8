import { supabase } from '@/lib/supabase';

export type MonitorAction = 'post' | 'dismiss' | 'hide';

export interface MonitorResult<T> {
  data: T | null;
  /** HTTP status from the function; 0 means the request never completed. */
  status: number;
}

function statusOf(error: unknown): number {
  const context = (error as { context?: { status?: number } })?.context;
  return typeof context?.status === 'number' ? context.status : 0;
}

/**
 * Every monitor request goes through the wall-monitor Edge Function with the
 * private token. A 404 means the link was switched off or replaced.
 */
export async function callMonitor<T>(
  token: string,
  body: Record<string, unknown>,
): Promise<MonitorResult<T>> {
  try {
    const { data, error } = await supabase.functions.invoke('wall-monitor', {
      body: { token, ...body },
    });
    if (error) return { data: null, status: statusOf(error) };
    return { data: (data as T) ?? null, status: 200 };
  } catch {
    return { data: null, status: 0 };
  }
}

export function weddingNameOf(wedding: unknown, fallback = 'The wedding'): string {
  if (typeof wedding === 'string' && wedding.trim()) return wedding.trim();
  if (wedding && typeof wedding === 'object') {
    const row = wedding as { title?: string | null; name?: string | null };
    const name = (row.title || row.name || '').trim();
    if (name) return name;
  }
  return fallback;
}

/** "21:04" for today, "Sat 21:04" for anything older. */
export function formatUploadedAt(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return time;
  return `${date.toLocaleDateString('en-GB', { weekday: 'short' })} ${time}`;
}

/** True when the queue item is a video rather than a still photo. */
export function isVideoItem(item: { media_type?: string | null; mime_type?: string | null }): boolean {
  if (item.media_type) return item.media_type === 'video';
  return Boolean(item.mime_type && item.mime_type.startsWith('video/'));
}

export function readableLabel(label: string | null): string {
  if (!label) return '';
  return label.replace(/[_-]+/g, ' ').trim();
}