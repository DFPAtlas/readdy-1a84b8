import { describe, expect, it } from 'vitest';
import { buildIlikeOrFilter, escapeIlikeTerm, quotePostgrestValue } from '../postgrestSearch';

const GUEST_COLUMNS = ['full_name', 'last_name', 'preferred_name', 'email'] as const;

describe('escapeIlikeTerm', () => {
  it('leaves ordinary names unchanged', () => {
    expect(escapeIlikeTerm('Amelia')).toBe('Amelia');
  });

  it('escapes LIKE wildcards and the escape character', () => {
    expect(escapeIlikeTerm('100%')).toBe('100\\%');
    expect(escapeIlikeTerm('ann_e')).toBe('ann\\_e');
    expect(escapeIlikeTerm('path\\name')).toBe('path\\\\name');
    expect(escapeIlikeTerm('star*')).toBe('star\\*');
  });
});

describe('quotePostgrestValue', () => {
  it('wraps the value in double quotes', () => {
    expect(quotePostgrestValue('%Amelia%')).toBe('"%Amelia%"');
  });

  it('escapes quotes and backslashes inside the value', () => {
    expect(quotePostgrestValue('say "hello"')).toBe('"say \\"hello\\""');
    expect(quotePostgrestValue('a\\b')).toBe('"a\\\\b"');
  });
});

describe('buildIlikeOrFilter', () => {
  it('returns null for empty or whitespace-only search', () => {
    expect(buildIlikeOrFilter(GUEST_COLUMNS, '')).toBeNull();
    expect(buildIlikeOrFilter(GUEST_COLUMNS, '   ')).toBeNull();
  });

  it('builds a quoted ILIKE clause for each column', () => {
    expect(buildIlikeOrFilter(['full_name', 'email'], 'Amelia')).toBe(
      'full_name.ilike."%Amelia%",email.ilike."%Amelia%"',
    );
  });

  it('keeps commas inside the quoted value so they cannot add extra filters', () => {
    const filter = buildIlikeOrFilter(['full_name', 'email'], 'Smith, Jr');
    expect(filter).toBe('full_name.ilike."%Smith, Jr%",email.ilike."%Smith, Jr%"');
    expect(filter).not.toMatch(/ilike\.%Smith, Jr%/);
  });

  it('keeps brackets inside the quoted value so they cannot break grouping', () => {
    expect(buildIlikeOrFilter(['internal_name'], 'Patel (evening)')).toBe(
      'internal_name.ilike."%Patel (evening)%"',
    );
  });

  it('treats % as a literal character rather than a wildcard', () => {
    expect(buildIlikeOrFilter(['full_name'], '100%')).toBe('full_name.ilike."%100\\\\%%"');
  });

  it('quotes a search that tries to inject another or-clause', () => {
    const injected = 'x,email.eq.secret@example.com';
    const filter = buildIlikeOrFilter(['full_name', 'email'], injected);
    expect(filter).toBe(
      'full_name.ilike."%x,email.eq.secret@example.com%",email.ilike."%x,email.eq.secret@example.com%"',
    );
    expect(filter?.startsWith('full_name.ilike."%')).toBe(true);
    expect(filter?.includes('",email.ilike."%')).toBe(true);
  });

  it('trims surrounding space and caps very long terms', () => {
    expect(buildIlikeOrFilter(['full_name'], '  Amelia  ')).toBe('full_name.ilike."%Amelia%"');
    const long = 'a'.repeat(250);
    const filter = buildIlikeOrFilter(['full_name'], long);
    expect(filter).toBe(`full_name.ilike."%${'a'.repeat(200)}%"`);
  });
});
