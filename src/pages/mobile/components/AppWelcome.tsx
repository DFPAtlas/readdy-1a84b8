import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MOBILE_APP_ASSETS, extractInviteToken } from '@/lib/mobileAppEntry';

const PRIMARY_BUTTON =
  'inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[var(--vowora-gold)] px-6 py-3.5 text-sm font-medium tracking-wide text-[var(--vowora-charcoal)] transition duration-200 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vowora-ivory)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--vowora-charcoal)]';

const SOLID_BUTTON =
  'inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[var(--vowora-ivory)] px-6 py-3.5 text-sm font-medium tracking-wide text-[var(--vowora-charcoal)] transition duration-200 hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vowora-ivory)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--vowora-charcoal)]';

const OUTLINE_BUTTON =
  'inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-[rgb(var(--vowora-ivory-rgb)/0.7)] px-6 py-3.5 text-sm font-medium tracking-wide text-[var(--vowora-ivory)] transition duration-200 hover:bg-[rgb(var(--vowora-ivory-rgb)/0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vowora-ivory)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--vowora-charcoal)]';

export default function AppWelcome() {
  const navigate = useNavigate();
  const [guestOpen, setGuestOpen] = useState(false);
  const [code, setCode] = useState('');
  const [guestError, setGuestError] = useState('');

  function openInvitation() {
    const token = extractInviteToken(code);
    if (!token) {
      setGuestError('Enter the invitation code, or paste the link the couple sent you.');
      return;
    }
    setGuestError('');
    navigate(`/invite/${encodeURIComponent(token)}`);
  }

  return (
    <section className="vowora-app relative flex min-h-[100dvh] w-full flex-col overflow-hidden">
      <img
        src={MOBILE_APP_ASSETS.welcomeBackground}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center md:object-[50%_18%]"
        fetchPriority="high"
      />
      <div className="vowora-scrim pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="vowora-veil-in relative z-10 mx-auto flex w-full max-w-[440px] flex-1 flex-col px-6 pb-9 pt-11 sm:pt-14">
        <div className="flex justify-center">
          <img
            src={MOBILE_APP_ASSETS.logo}
            alt="Vowora"
            title="Vowora — wedding planning app"
            className="vowora-rise h-auto w-[180px] max-w-full sm:w-[208px]"
          />
        </div>

        <div className="mt-auto flex flex-col items-center text-center">
          <h1
            className="vowora-rise font-heading text-[2rem] leading-[1.12] text-[var(--vowora-ivory)] sm:text-[2.55rem]"
            style={{ animationDelay: '110ms' }}
          >
            Your forever starts here.
          </h1>

          <p
            className="vowora-rise mt-3 max-w-[320px] text-[13px] leading-relaxed text-[rgb(var(--vowora-ivory-rgb)/0.8)]"
            style={{ animationDelay: '170ms' }}
          >
            Plan the day, welcome your guests and keep everyone close — all in one calm place.
          </p>

          <div
            className="vowora-rise mt-8 flex w-full flex-col gap-3"
            style={{ animationDelay: '230ms' }}
          >
            <Link to="/signup" className={PRIMARY_BUTTON}>
              <i className="ri-heart-3-line text-base" aria-hidden="true" />
              Start Planning Your Wedding
            </Link>

            <Link to="/login" className={SOLID_BUTTON}>
              <i className="ri-login-box-line text-base" aria-hidden="true" />
              Sign In
            </Link>

            <button
              type="button"
              onClick={() => {
                setGuestOpen((open) => !open);
                setGuestError('');
              }}
              className={OUTLINE_BUTTON}
              aria-expanded={guestOpen}
              aria-controls="vowora-guest-entry"
            >
              <i className="ri-group-line text-base" aria-hidden="true" />
              Join a Wedding as a Guest
            </button>
          </div>

          {guestOpen && (
            <div
              id="vowora-guest-entry"
              className="vowora-rise mt-4 w-full rounded-lg border border-[rgb(var(--vowora-ivory-rgb)/0.35)] bg-[rgb(var(--vowora-charcoal-rgb)/0.72)] p-4 text-left"
            >
              <label
                htmlFor="vowora-invite-code"
                className="block text-[10px] uppercase tracking-[0.24em] text-[rgb(var(--vowora-ivory-rgb)/0.72)]"
              >
                Invitation code or link
              </label>
              <input
                id="vowora-invite-code"
                name="invitation"
                type="text"
                autoComplete="off"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  if (guestError) setGuestError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    openInvitation();
                  }
                }}
                placeholder="Paste your invitation link"
                className="mt-2 w-full rounded-md border border-[rgb(var(--vowora-ivory-rgb)/0.3)] bg-[rgb(var(--vowora-ivory-rgb)/0.08)] px-3 py-2.5 text-sm text-[var(--vowora-ivory)] placeholder:text-[rgb(var(--vowora-ivory-rgb)/0.45)] focus:border-[var(--vowora-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--vowora-gold)]"
              />
              {guestError && (
                <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-[rgb(var(--vowora-ivory-rgb)/0.92)]">
                  <i className="ri-error-warning-line mt-[1px] text-sm" aria-hidden="true" />
                  {guestError}
                </p>
              )}
              <button type="button" onClick={openInvitation} className={`${PRIMARY_BUTTON} mt-3`}>
                Open my invitation
              </button>
            </div>
          )}

          <p
            className="vowora-rise mt-8 font-heading text-sm italic text-[rgb(var(--vowora-ivory-rgb)/0.58)]"
            style={{ animationDelay: '300ms' }}
          >
            Your love. Your day. Your Vowora.
          </p>
        </div>
      </div>
    </section>
  );
}