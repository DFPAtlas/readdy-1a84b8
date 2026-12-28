import { describe, it, expect } from 'vitest';
import {
  LOCAL_DEV_SITE_ORIGIN,
  resolvePublicSiteOrigin,
  resolvePublicSiteOriginFromEnv,
} from '../../../supabase/functions/_shared/publicSiteOrigin';

describe('public site redirects', () => {
  it.each([undefined, '', 'PUBLIC_SITE_URL', 'javascript:alert(1)', 'https://user:password@example.com'])(
    'refuses unusable production configuration %s',
    value => {
      expect(() => resolvePublicSiteOrigin(value)).toThrow(/PUBLIC_SITE_URL/);
    },
  );
  it('uses the configured origin without duplicating paths or slashes', () => {
    expect(resolvePublicSiteOrigin(' https://vowora.uk/app/ ')).toBe('https://vowora.uk');
    expect(resolvePublicSiteOrigin('https://preview.example.com/')).toBe('https://preview.example.com');
    expect(resolvePublicSiteOrigin('http://localhost:3000')).toBe('http://localhost:3000');
  });
  it('keeps local development workable when the site URL is unset', () => {
    expect(resolvePublicSiteOrigin(undefined, 'local')).toBe(LOCAL_DEV_SITE_ORIGIN);
    expect(resolvePublicSiteOrigin('', 'development')).toBe(LOCAL_DEV_SITE_ORIGIN);
  });
  it('still refuses an unusable URL in local development', () => {
    expect(() => resolvePublicSiteOrigin('javascript:alert(1)', 'local')).toThrow(/PUBLIC_SITE_URL/);
  });
  it('reads PUBLIC_SITE_URL, then SITE_URL, from the environment', () => {
    const env = (vars: Record<string, string>) => (name: string) => vars[name];
    expect(resolvePublicSiteOriginFromEnv(env({ PUBLIC_SITE_URL: 'https://vowora.uk' }))).toBe('https://vowora.uk');
    expect(resolvePublicSiteOriginFromEnv(env({ SITE_URL: 'https://preview.example.com' }))).toBe('https://preview.example.com');
    expect(() => resolvePublicSiteOriginFromEnv(env({ ENVIRONMENT: 'production' }))).toThrow(/PUBLIC_SITE_URL/);
  });
});
