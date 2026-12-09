import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './env';
import { rootAuthCallbackPath } from './authCallback';

// Keep the original invite token so the callback can match the session that the
// SDK establishes. It removes the fragment before the callback page mounts.
export const initialInviteAccessToken = (() => {
  if (typeof window === 'undefined') return null;
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  return fragment.get('type') === 'invite' ? fragment.get('access_token') : null;
})();

// Supabase falls back to Site URL when an email redirect is not allowlisted.
// Capture that return before the auth SDK consumes and removes its URL tokens.
if (typeof window !== 'undefined') {
  const callback = rootAuthCallbackPath(new URL(window.location.href), typeof __BASE_PATH__ === 'string' ? __BASE_PATH__ : '/');
  if (callback) window.history.replaceState(window.history.state, '', callback);
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
