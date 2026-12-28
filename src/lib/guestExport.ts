/** Page size for guest CSV export. Keeps each request well under typical PostgREST row caps. */
export const GUEST_EXPORT_PAGE_SIZE = 500;

/** Hard stop so a stuck pager cannot loop forever on a huge or broken wedding. */
export const GUEST_EXPORT_MAX_ROWS = 50_000;

/**
 * Escape a CSV cell and neutralise spreadsheet formulas.
 * Values that start with =, +, - or @ are prefixed with a quote so Excel
 * and similar tools treat them as text.
 */
export function escapeGuestCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  let s = String(val);
  // Prefix first so a formula that also contains quotes is still treated as text.
  if (s.startsWith('=') || s.startsWith('+') || s.startsWith('-') || s.startsWith('@')) s = `'${s}`;
  if (s.includes(',') || s.includes('"') || s.includes('\n')) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Load every matching row by requesting successive ranges.
 * `fetchPage(from, to)` must return at most `pageSize` rows for that inclusive range.
 */
export async function collectPagedRows<T>(
  fetchPage: (from: number, to: number) => Promise<T[]>,
  pageSize: number = GUEST_EXPORT_PAGE_SIZE,
  maxRows: number = GUEST_EXPORT_MAX_ROWS,
): Promise<T[]> {
  if (pageSize < 1) throw new Error('Page size must be at least 1');

  const rows: T[] = [];
  let from = 0;

  for (;;) {
    const page = await fetchPage(from, from + pageSize - 1);
    rows.push(...page);
    if (rows.length > maxRows) {
      throw new Error('This export is too large to download in one file');
    }
    if (page.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}
