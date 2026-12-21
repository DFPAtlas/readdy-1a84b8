import { MOBILE_APP_ASSETS } from '@/lib/mobileAppEntry';

interface AppSplashProps {
  /** True while the screen is fading out into the next view. */
  leaving: boolean;
  /** True when initialising is taking noticeably longer than expected. */
  slow: boolean;
  onRetry: () => void;
  onOpenWebsite: () => void;
}

export default function AppSplash({ leaving, slow, onRetry, onOpenWebsite }: AppSplashProps) {
  return (
    <div
      className={`vowora-app fixed inset-0 z-50 flex items-center justify-center transition-opacity duration-500 ease-out ${
        leaving ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="relative flex h-full w-full max-w-[560px] items-center justify-center">
        <img
          src={MOBILE_APP_ASSETS.loadingScreen}
          alt="Vowora"
          className="block max-h-full max-w-full object-contain"
          fetchPriority="high"
        />

        <div
          className="absolute inset-x-0 flex flex-col items-center gap-2.5"
          style={{ top: '68%' }}
          aria-hidden="true"
        >
          <span className="vowora-splash-track">
            <span className="vowora-splash-sweep" />
          </span>
          <span className="text-[10px] uppercase tracking-[0.32em] text-[var(--vowora-gold)]">
            Preparing
          </span>
        </div>
      </div>

      <span className="sr-only">Loading Vowora</span>

      {slow && (
        <div className="absolute inset-x-0 bottom-8 z-10 mx-auto flex w-full max-w-[340px] flex-col items-center gap-3 px-6 text-center">
          <p className="text-[13px] leading-relaxed text-[rgb(var(--vowora-charcoal-rgb)/0.75)]">
            This is taking longer than usual. Check your connection and try again.
          </p>
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-md bg-[var(--vowora-gold)] px-4 py-2.5 text-[13px] font-medium text-[var(--vowora-charcoal)] transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vowora-charcoal)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--vowora-ivory)]"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={onOpenWebsite}
              className="inline-flex w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-[rgb(var(--vowora-charcoal-rgb)/0.3)] px-4 py-2.5 text-[13px] font-medium text-[var(--vowora-charcoal)] transition hover:bg-[rgb(var(--vowora-charcoal-rgb)/0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vowora-charcoal)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--vowora-ivory)]"
            >
              Open the website
            </button>
          </div>
        </div>
      )}
    </div>
  );
}