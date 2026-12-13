import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import InvitationAccessPage from './page';

const mocks = vi.hoisted(() => ({
  id: 'a',
  generate: vi.fn(),
  write: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ invitationId: mocks.id }),
  useNavigate: () => vi.fn(),
}));
vi.mock('@/components/feature/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/useActiveWedding', () => ({ useActiveWedding: () => ({ weddingId: 'qa' }) }));
vi.mock('@/hooks/useInvitationSend', () => ({
  useInvitationAccessToken: () => ({ generating: false, revoking: false, generateLink: mocks.generate }),
  useInvitationSend: () => ({ sending: false }),
}));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from(table: string) {
      return {
        select() { return this; },
        eq() { return this; },
        order() { return this; },
        limit() { return this; },
        data: [],
        maybeSingle() {
          return Promise.resolve({ data: table === 'invitations'
            ? { id: mocks.id, internal_name: 'QA ' + mocks.id, status: 'sent' }
            : { status: 'active', token_version: 1, delivery_channel: 'email' } });
        },
      };
    },
  },
}));

const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const url = 'https://example.test/invite/fixture-a';
const createButton = () => screen.findByRole('button', { name: /Create and copy link/i });
const copiedButton = () => screen.findByRole('button', { name: /Copied/i });

beforeEach(() => {
  mocks.id = 'a';
  mocks.generate.mockReset().mockResolvedValue({ inviteUrl: url });
  mocks.write.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: mocks.write } });
});
afterEach(() => {
  if (original) Object.defineProperty(navigator, 'clipboard', original);
  else Reflect.deleteProperty(navigator, 'clipboard');
});

describe('private invitation link copying', () => {
  it('copies the generated URL on the first click and reuses it on repeat', async () => {
    render(<InvitationAccessPage />);
    const create = await createButton();
    expect(mocks.generate).not.toHaveBeenCalled();
    fireEvent.click(create);
    fireEvent.click(await copiedButton());
    await waitFor(() => expect(mocks.write.mock.calls).toEqual([[url], [url]]));
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });

  it('prevents a second generation while the first is pending', async () => {
    let finish!: (value: { inviteUrl: string }) => void;
    mocks.generate.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    render(<InvitationAccessPage />);
    const button = await createButton();
    fireEvent.click(button);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    await act(async () => { finish({ inviteUrl: url }); });
    expect(mocks.write).toHaveBeenCalledWith(url);
  });

  it.each([null, { inviteUrl: '  ' }])('never copies an empty result (%j)', async result => {
    mocks.generate.mockResolvedValueOnce(result);
    render(<InvitationAccessPage />);
    fireEvent.click(await createButton());
    await screen.findByText(/Nothing was copied/);
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it('shows a selectable fallback and retries the same link on clipboard denial', async () => {
    mocks.write.mockRejectedValueOnce(new Error('denied'));
    render(<InvitationAccessPage />);
    fireEvent.click(await createButton());
    const input = await screen.findByLabelText('Private invitation link');
    expect(input).toHaveValue(url);
    expect(screen.queryByText(/Link copied\./)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Copy link$/i }));
    await copiedButton();
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(mocks.write.mock.calls).toEqual([[url], [url]]);
    expect(screen.queryByLabelText('Private invitation link')).toBeNull();
  });

  it('discards a late result when switching invitations', async () => {
    let finish!: (value: { inviteUrl: string }) => void;
    mocks.generate.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const view = render(<InvitationAccessPage />);
    fireEvent.click(await createButton());
    mocks.id = 'b';
    view.rerender(<InvitationAccessPage />);
    await screen.findByText('QA b');
    await act(async () => { finish({ inviteUrl: url }); });
    expect(mocks.write).not.toHaveBeenCalled();
  });
});
