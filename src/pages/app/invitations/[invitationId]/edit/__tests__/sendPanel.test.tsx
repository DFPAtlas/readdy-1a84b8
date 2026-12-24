import type { ComponentProps } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SendPanel from '../components/SendPanel';

vi.mock('../components/InvitationRenderer', () => ({ default: () => null }));
afterEach(cleanup);

type Props = ComponentProps<typeof SendPanel>;

function setup(props: Partial<Props> = {}) {
  const onSend = vi.fn().mockResolvedValue(undefined);
  const view = render(
    <SendPanel
      document={{} as Props['document']}
      verifiedSenders={[]}
      sendersLoading={false}
      sendersError={null}
      onRetrySenders={vi.fn()}
      onSend={onSend}
      submissionState="idle"
      submissionResult={null}
      onDismissResult={vi.fn()}
      {...props}
    />,
  );
  const to = screen.getByPlaceholderText('Enter email and press Enter');
  fireEvent.change(to, { target: { value: 'guest@example.com' } });
  fireEvent.keyDown(to, { key: 'Enter' });
  fireEvent.change(screen.getByPlaceholderText(/You're invited/), { target: { value: 'Join us' } });
  return { onSend, view };
}

it("sends from Vowora's address when the couple has no verified sender", () => {
  const { onSend } = setup();
  screen.getByText('Your names, sent by Vowora');
  fireEvent.click(screen.getByRole('button', { name: /Send Invitation/ }));
  expect(onSend).toHaveBeenCalledWith(
    expect.objectContaining({ senderId: '', recipients: ['guest@example.com'], mode: 'now' }),
  );
});

it('does not send while the sender lookup has failed', () => {
  const { onSend } = setup({ sendersError: 'offline' });
  fireEvent.click(screen.getByRole('button', { name: /Send Invitation/ }));
  expect(onSend).not.toHaveBeenCalled();
});

it('passes the chosen time on the first Confirm Schedule click', () => {
  const { onSend, view } = setup();
  fireEvent.click(screen.getByRole('button', { name: /Schedule for later/ }));
  const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  fireEvent.change(view.container.querySelector('input[type=date]')!, { target: { value: day } });
  fireEvent.change(view.container.querySelector('input[type=time]')!, { target: { value: '12:00' } });
  fireEvent.click(screen.getByRole('button', { name: /Confirm Schedule/ }));
  expect(onSend).toHaveBeenCalledWith(
    expect.objectContaining({ mode: 'scheduled', scheduledFor: new Date(`${day}T12:00:00`).toISOString() }),
  );
});
