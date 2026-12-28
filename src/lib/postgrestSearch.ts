/**
 * Helpers for guest and invitation search against PostgREST.
 *
 * `.or('column.ilike.%term%')` interpolates the raw search string into the
 * filter grammar. A comma, bracket, quote or `%` can then break the query
 * or widen the match. These helpers escape LIKE wildcards and quote the
 * value so reserved characters stay inside the search term.
 */

const MAX_SEARCH_LENGTH = 200;

/** Escape `\`, `%`, `_` and `*` so they match literally in ILIKE. */
export function escapeIlikeTerm(term: string): string {
  return term.replace(/[\\%_*]/g, '\\$&');
}

/**
 * Quote a PostgREST filter value. Inside quotes, `\` and `"` are escaped
 * with a backslash so commas and brackets cannot split the `.or()` list.
 */
export function quotePostgrestValue(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Build a PostgREST `.or()` ILIKE filter across the given columns.
 * Returns null when the search box is empty or only whitespace.
 */
export function buildIlikeOrFilter(columns: readonly string[], rawSearch: string): string | null {
  const term = rawSearch.trim().slice(0, MAX_SEARCH_LENGTH);
  if (!term || columns.length === 0) return null;

  const pattern = `%${escapeIlikeTerm(term)}%`;
  const quoted = quotePostgrestValue(pattern);
  return columns.map((column) => `${column}.ilike.${quoted}`).join(',');
}
