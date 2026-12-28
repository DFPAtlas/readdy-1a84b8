import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { edgeFunctionUrl } from '@/lib/edgeFunctions';
import { usePageSeo } from '@/hooks/usePageSeo';
import {
  GIFT_STATUS_MAX_ATTEMPTS,
  GIFT_STATUS_POLL_INTERVAL_MS,
  outcomeFromStatusResponse,
  validContributionId,
  type GiftContributionStatusResponse,
} from '@/lib/giftContributionStatus';

const STATUS_URL = edgeFunctionUrl('gift-fund-contribution-status');
const SESSION_KEY = 'vowora_guest_session';

type PageStatus = 'confirming' | 'confirmed' | 'pending' | 'failed' | 'error';

export default function ContributionSuccessPage() {
  usePageSeo({
    title: 'Gift Contribution Status — Vowora',
    description: 'This page checks whether a wedding gift contribution has been confirmed. It is excluded from search engines.',
    path: '/guest/fund/contribution/success',
    noindex: true,
  });

  const [searchParams] = useSearchParams();
  const contributionId = searchParams.get('contribution_id');
  const [status, setStatus] = useState<PageStatus>('confirming');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!contributionId) {
      setStatus('error');
      setErrorMsg('No contribution reference found.');
      return;
    }
    if (!validContributionId(contributionId)) {
      setStatus('error');
      setErrorMsg('This contribution reference is not valid.');
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (next: PageStatus, message = '') => {
      if (cancelled) return;
      setStatus(next);
      if (message) setErrorMsg(message);
    };

    const poll = async () => {
      attempts++;
      try {
        const sessionHash = sessionStorage.getItem(SESSION_KEY);
        const res = await fetch(STATUS_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contribution_id: contributionId,
            session_hash: sessionHash || undefined,
          }),
        });

        const payload = await res.json().catch(() => null) as GiftContributionStatusResponse | null;
        if (cancelled) return;

        if (res.ok && payload) {
          const outcome = outcomeFromStatusResponse(payload);
          if (outcome === 'confirmed') {
            finish('confirmed');
            return;
          }
          if (outcome === 'failed') {
            finish('failed');
            return;
          }
        }
      } catch {
        // Keep polling while confirmation is still in flight.
      }

      if (attempts >= GIFT_STATUS_MAX_ATTEMPTS) {
        finish(
          'pending',
          'We could not confirm this gift yet. If you were charged, the couple will see it once payment confirmation completes.',
        );
        return;
      }

      timer = setTimeout(() => {
        void poll();
      }, GIFT_STATUS_POLL_INTERVAL_MS);
    };

    void poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [contributionId]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        {status === 'confirming' && (
          <>
            <div className="w-16 h-16 mx-auto flex items-center justify-center rounded-full bg-primary-50 text-primary-500 mb-6">
              <i className="ri-loader-4-line animate-spin text-3xl" />
            </div>
            <h1 className="font-heading text-2xl text-foreground-900 mb-3">Confirming your gift...</h1>
            <p className="text-sm text-foreground-500">We&apos;re verifying your contribution. This may take a moment.</p>
          </>
        )}

        {status === 'confirmed' && (
          <>
            <div className="w-16 h-16 mx-auto flex items-center justify-center rounded-full bg-accent-50 text-accent-500 mb-6">
              <i className="ri-heart-fill text-3xl" />
            </div>
            <h1 className="font-heading text-2xl text-foreground-900 mb-3">Thank you for your gift!</h1>
            <p className="text-sm text-foreground-600 mb-6 leading-relaxed">
              Your contribution has been received and the couple will be delighted. You&apos;ll receive a confirmation by email if you provided one.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-primary-500 text-white text-sm font-label font-medium hover:bg-primary-600 transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to home
              </Link>
            </div>
          </>
        )}

        {status === 'pending' && (
          <>
            <div className="w-16 h-16 mx-auto flex items-center justify-center rounded-full bg-amber-50 text-amber-600 mb-6">
              <i className="ri-time-line text-3xl" />
            </div>
            <h1 className="font-heading text-2xl text-foreground-900 mb-3">Payment still confirming</h1>
            <p className="text-sm text-foreground-600 mb-6 leading-relaxed">
              {errorMsg || 'We could not confirm this gift yet. If you were charged, the couple will see it once payment confirmation completes.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-primary-500 text-white text-sm font-label font-medium hover:bg-primary-600 transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to home
              </Link>
            </div>
          </>
        )}

        {status === 'failed' && (
          <>
            <div className="w-16 h-16 mx-auto flex items-center justify-center rounded-full bg-red-50 text-red-500 mb-6">
              <i className="ri-error-warning-line text-3xl" />
            </div>
            <h1 className="font-heading text-2xl text-foreground-900 mb-3">Contribution not completed</h1>
            <p className="text-sm text-foreground-600 mb-6 leading-relaxed">
              This gift was not recorded as paid. If you were charged, please contact support with your payment receipt.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-primary-500 text-white text-sm font-label font-medium hover:bg-primary-600 transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to home
              </Link>
            </div>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-16 h-16 mx-auto flex items-center justify-center rounded-full bg-red-50 text-red-500 mb-6">
              <i className="ri-error-warning-line text-3xl" />
            </div>
            <h1 className="font-heading text-2xl text-foreground-900 mb-3">Something went wrong</h1>
            <p className="text-sm text-foreground-600 mb-6">{errorMsg || 'We could not confirm your contribution status. If you were charged, please contact support.'}</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                to="/"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-primary-500 text-white text-sm font-label font-medium hover:bg-primary-600 transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to home
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
