import { describe, expect, it } from 'vitest';
import { sniffVideoType, maxVideoSeconds, maxVideoBytes, sharedVideoPath, validSharedVideoPath, SHARED_VIDEO_MAX_BYTES } from '../../../supabase/functions/_shared/sharedUpload';
const b = (...xs: number[]) => new Uint8Array(xs);
describe('shared video rules', () => {
  it('sniffs mp4, mov, webm', () => {
    expect(sniffVideoType(b(0,0,0,0x18,0x66,0x74,0x79,0x70,0x69,0x73,0x6f,0x6d))).toBe('video/mp4');
    expect(sniffVideoType(b(0,0,0,0x14,0x66,0x74,0x79,0x70,0x71,0x74,0x20,0x20))).toBe('video/quicktime');
    expect(sniffVideoType(b(0x1a,0x45,0xdf,0xa3,0,0,0,0,0,0,0,0))).toBe('video/webm');
    expect(sniffVideoType(b(0xff,0xd8,0xff,0,0,0,0,0,0,0,0,0))).toBeNull();
  });
  it('limits', () => {
    expect(maxVideoSeconds(0)).toBe(60); expect(maxVideoSeconds(30)).toBe(30); expect(maxVideoSeconds(999)).toBe(180);
    expect(maxVideoBytes(0)).toBe(SHARED_VIDEO_MAX_BYTES); expect(maxVideoBytes(10)).toBe(10);
  });
  it('paths', () => {
    const w='850fafe9-fc87-49aa-83db-f365263221fc', a='f7f11503-cbd7-4f31-984d-e673dea12406', id='64c89943-70e8-406c-96d6-d33e1f00498b';
    const p = sharedVideoPath(w,a,id,'video/quicktime');
    expect(p).toBe(`galleries/${w}/${a}/${id}.mov`);
    expect(validSharedVideoPath(p,w,a)).toBe(true);
    expect(validSharedVideoPath(`galleries/${w}/${a}/../x.mp4`,w,a)).toBe(false);
    expect(validSharedVideoPath(p,w,id)).toBe(false);
  });
});
