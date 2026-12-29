import { describe, expect, it, vi } from 'vitest';
import {
  collectPagedRows,
  escapeGuestCsvCell,
  GUEST_EXPORT_PAGE_SIZE,
} from '../guestExport';

describe('escapeGuestCsvCell', () => {
  it('returns an empty string for missing values', () => {
    expect(escapeGuestCsvCell(null)).toBe('');
    expect(escapeGuestCsvCell(undefined)).toBe('');
  });

  it('quotes values that contain commas, quotes or newlines', () => {
    expect(escapeGuestCsvCell('Patel, household')).toBe('"Patel, household"');
    expect(escapeGuestCsvCell('She said "hello"')).toBe('"She said ""hello"""');
    expect(escapeGuestCsvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('prefixes spreadsheet formulas so they are not executed', () => {
    expect(escapeGuestCsvCell('=IMPORTXML("url")')).toBe('"\'=IMPORTXML(""url"")"');
    expect(escapeGuestCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeGuestCsvCell('+441234')).toBe("'+441234");
    expect(escapeGuestCsvCell('-1+2')).toBe("'-1+2");
    expect(escapeGuestCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('leaves ordinary guest names unchanged', () => {
    expect(escapeGuestCsvCell('Amelia')).toBe('Amelia');
  });
});

describe('collectPagedRows', () => {
  it('returns a single short page without a second request', async () => {
    const fetchPage = vi.fn(async () => ['a', 'b']);
    await expect(collectPagedRows(fetchPage, 10)).resolves.toEqual(['a', 'b']);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith(0, 9);
  });

  it('keeps requesting ranges until a short page arrives', async () => {
    const pages = [
      Array.from({ length: 3 }, (_, i) => `g${i}`),
      Array.from({ length: 3 }, (_, i) => `g${i + 3}`),
      ['g6'],
    ];
    const fetchPage = vi.fn(async (from: number) => {
      const index = from / 3;
      return pages[index] || [];
    });

    await expect(collectPagedRows(fetchPage, 3)).resolves.toEqual([
      'g0', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6',
    ]);
    expect(fetchPage).toHaveBeenCalledTimes(3);
    expect(fetchPage).toHaveBeenNthCalledWith(1, 0, 2);
    expect(fetchPage).toHaveBeenNthCalledWith(2, 3, 5);
    expect(fetchPage).toHaveBeenNthCalledWith(3, 6, 8);
  });

  it('stops on an empty first page', async () => {
    const fetchPage = vi.fn(async () => []);
    await expect(collectPagedRows(fetchPage, GUEST_EXPORT_PAGE_SIZE)).resolves.toEqual([]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('throws when the collected rows exceed the safety cap', async () => {
    const fetchPage = vi.fn(async () => ['a', 'b']);
    await expect(collectPagedRows(fetchPage, 2, 3)).rejects.toThrow(/too large/);
  });
});
