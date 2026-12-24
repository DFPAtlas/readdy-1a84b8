// Frontend mirror of supabase/functions/_shared/relations.ts
/** PostgREST returns to-one joins as objects, but the untyped client infers arrays. Accept either. */
export function oneRelation<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}
