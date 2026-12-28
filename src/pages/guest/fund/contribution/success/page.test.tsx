import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ContributionSuccessPage from './page';

const CONTRIBUTION_ID = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';

function renderPage(search = `?contribution_id=${CONTRIBUTION_ID}`) {
  return render(
    <MemoryRouter initialEntries={[`/guest/fund/contribution/success${search}`]}>
      <ContributionSuccessPage />
    </MemoryRouter>,
  );
}

async function finishPolling() {
  for (let i = 0; i < 16; i++) {
    await act(async () => {
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(2000);
    });
  }
}

describe('ContributionSuccessPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows an error when the contribution reference is missing', async () => {
    renderPage('');
    expect(await screen.findByText('No contribution reference found.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toBeInTheDocument();
    expect(screen.queryByText('Thank you for your gift!')).not.toBeInTheDocument();
  });

  it('thanks the guest only after the contribution is confirmed paid', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ found: true, payment_status: 'paid', outcome: 'confirmed' }),
    } as Response);

    renderPage();

    expect(await screen.findByText('Thank you for your gift!')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/functions/v1/gift-fund-contribution-status'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ contribution_id: CONTRIBUTION_ID }),
      }),
    );
  });

  it('does not thank the guest when payment is still processing', async () => {
    vi.useFakeTimers();
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ found: true, payment_status: 'processing', outcome: 'pending' }),
    } as Response);

    renderPage();
    expect(screen.getByText('Confirming your gift...')).toBeInTheDocument();

    await finishPolling();

    expect(screen.getByText('Payment still confirming')).toBeInTheDocument();
    expect(screen.queryByText('Thank you for your gift!')).not.toBeInTheDocument();
  });

  it('does not assume success when the guest session is missing', async () => {
    vi.useFakeTimers();
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ found: true, payment_status: 'processing', outcome: 'pending' }),
    } as Response);

    renderPage();
    await finishPolling();

    expect(screen.getByText('Payment still confirming')).toBeInTheDocument();
    expect(screen.queryByText('Thank you for your gift!')).not.toBeInTheDocument();
  });

  it('shows a failed state when the payment did not complete', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({ found: true, payment_status: 'failed', outcome: 'failed' }),
    } as Response);

    renderPage();

    expect(await screen.findByText('Contribution not completed')).toBeInTheDocument();
    expect(screen.queryByText('Thank you for your gift!')).not.toBeInTheDocument();
  });
});
