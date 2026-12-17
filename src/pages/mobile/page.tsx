import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthProvider';
import { usePageSeo } from '@/hooks/usePageSeo';
import { resolveAppDestination, safeAppNextPath } from '@/lib/mobileAppEntry';
import AppSplash from '@/pages/mobile/components/AppSplash';
import AppWelcome from '@/pages/mobile/components/AppWelcome';
import '@/pages/mobile/mobile-app.css';

/** How long the loading screen waits before offering a way out. */
const SLOW_START_MS = 9000;
/** Length of the cross-fade out of the loading screen. */
const FADE_MS = 420;

/**
 * Module level, so the loading screen plays once per application launch and
 * never again while the visitor moves around inside the app.
 */
let launchSplashPlayed = false;

type LaunchPhase = 'loading' | 'leaving' | 'welcome';

export default function MobileAppLaunchPage() {
  usePageSeo({
    title: 'Vowora App — Your forever starts here',
    description:
      'The Vowora wedding planning app: start planning your wedding, sign in to your account, or open a wedding invitation as a guest.',
    path: '/mobile',
    noindex: true,
  });

  const { loading, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = safeAppNextPath(searchParams.get('next'));

  const [phase, setPhase] = useState<LaunchPhase>(() =>
    launchSplashPlayed ? 'welcome' : 'loading',
  );
  const [slow, setSlow] = useState(false);
  const settledRef = useRef(false);
  const mountedRef = useRef(true);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
  }, []);

  /** Fade the loading screen away, then run the final step. */
  const finishLaunch = useCallback((next: () => void) => {
    launchSplashPlayed = true;
    setPhase('leaving');
    fadeTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      next();
    }, FADE_MS);
  }, []);

  // Decide where the launch ends once the existing session has been read.
  useEffect(() => {
    if (phase !== 'loading' || loading || settledRef.current) return;
    settledRef.current = true;
    setSlow(false);

    // An invitation, RSVP or account deep link keeps its intended destination.
    if (nextPath) {
      finishLaunch(() => navigate(nextPath, { replace: true }));
      return;
    }

    // Returning couples continue straight into their authorised area.
    if (isAuthenticated && user) {
      resolveAppDestination(user.id)
        .catch(() => '/app/dashboard')
        .then((destination) => {
          finishLaunch(() => navigate(destination, { replace: true }));
        });
      return;
    }

    // Everyone else meets the welcome screen.
    finishLaunch(() => setPhase('welcome'));
  }, [phase, loading, isAuthenticated, user, nextPath, navigate, finishLaunch]);

  // A session that becomes available later still skips the welcome screen.
  useEffect(() => {
    if (phase !== 'welcome' || loading || !isAuthenticated || !user || nextPath) return;
    resolveAppDestination(user.id)
      .catch(() => '/app/dashboard')
      .then((destination) => navigate(destination, { replace: true }));
  }, [phase, loading, isAuthenticated, user, nextPath, navigate]);

  // Never leave someone staring at an indicator forever.
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_START_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (phase === 'welcome') return <AppWelcome />;

  return (
    <AppSplash
      leaving={phase === 'leaving'}
      slow={slow && phase === 'loading'}
      onRetry={() => window.location.reload()}
      onOpenWebsite={() => navigate('/', { replace: true })}
    />
  );
}