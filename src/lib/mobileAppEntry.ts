import { supabase } from '@/lib/supabase';

/**
 * Branding artwork supplied for the mobile application.
 * Used by the app launch screens only — the website keeps its own assets.
 */
export const MOBILE_APP_ASSETS = {
  loadingScreen:
    'https://storage.helloreaddy.io/project_files/db465b55-2978-4a6e-8202-84a3a77c69f8/980900f0-7d90-4981-af89-b7d46d99d746_compressed_Vowora-Loading-Screen.webp',
  welcomeBackground:
    'https://storage.helloreaddy.io/project_files/db465b55-2978-4a6e-8202-84a3a77c69f8/9b18d402-b27f-4a81-9797-1adbd8064bdc_compressed_Vowora-Welcome-Background.webp',
  logo: 'https://storage.helloreaddy.io/project_files/db465b55-2978-4a6e-8202-84a3a77c69f8/20729749-5118-407a-bfd5-c26c5d2b481e_compressed_Vowora-Logo-Transparent.webp',
} as const;

/**
 * Only in-app destinations are honoured, so an app launch can never be
 * bounced to an external address by a crafted link.
 */
export function safeAppNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value.startsWith('/')) return null;
  if (value.startsWith('//')) return null;
  if (value === '/mobile' || value.startsWith('/mobile?') || value.startsWith('/mobile#')) return null;
  return value;
}

/**
 * Accepts either a bare invitation code or a full invitation link and returns
 * the token the existing invitation flow expects. Nothing is invented: the
 * value is handed straight to the established /invite/:token route.
 */
export function extractInviteToken(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  const fromLink = value.match(/\/invite\/([^/?#\s]+)/i);
  if (fromLink) {
    try {
      return decodeURIComponent(fromLink[1]);
    } catch {
      return fromLink[1];
    }
  }

  if (/^https?:\/\//i.test(value)) return null;
  if (/^[^\s/?#]+$/.test(value)) return value;
  return null;
}

/**
 * Mirrors the destination the sign-in page resolves, so a returning user
 * lands on the area their role already allows.
 */
export async function resolveAppDestination(userId: string): Promise<string> {
  try {
    const { data, error } = await supabase
      .from('platform_admins')
      .select('user_id')
      .eq('user_id', userId)
      .eq('active', true)
      .maybeSingle();
    if (!error && data) return '/app/admin/operations';
  } catch {
    // Fall through to the standard dashboard.
  }
  return '/app/dashboard';
}