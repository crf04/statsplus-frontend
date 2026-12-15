import { act, render, fireEvent, screen } from '@testing-library/react';
import { apiClient } from '../config';
import ConnectionCheck from './ConnectionCheck';

let mockUid = 'one';
jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: { uid: mockUid } }),
}));
jest.mock('../utils/axiosConfig', () => ({ get: jest.fn() }));

test('only a recorded success confirms a call, and changing accounts clears it', async () => {
  apiClient.get
    .mockResolvedValueOnce({ data: { last_success_at: null } })
    .mockResolvedValueOnce({ data: { last_success_at: '2026-02-30T01:30:00+00:00' } })
    .mockResolvedValueOnce({ data: { last_success_at: '2026-10-15T01:30:00.031244+00:00' } });
  const { rerender } = render(<ConnectionCheck />);
  const check = () => fireEvent.click(screen.getByRole('button', { name: 'Check activity' }));
  expect(await screen.findByText(/No successful call recorded in the past 24 hours/)).toBeVisible();
  check();
  expect(await screen.findByText(/Couldn’t check activity/)).toBeVisible();
  check();
  expect(await screen.findByText(/Last successful call/)).toHaveTextContent('Oct 14, 2026');
  mockUid = 'two';
  rerender(<ConnectionCheck />);
  expect(screen.queryByText(/Last successful call/)).not.toBeInTheDocument();
});

test('a call before the test stays historical and a fresh success on return ends automatic checks', async () => {
  mockUid = 'fresh';
  apiClient.get
    .mockResolvedValueOnce({ data: { last_success_at: '2026-01-02T03:59:59+00:00' } })
    .mockResolvedValueOnce({ data: { last_success_at: '2026-01-02T04:00:05+00:00' } })
    .mockResolvedValue({ data: { last_success_at: null } });
  const { unmount } = render(<ConnectionCheck startedAt={Date.parse('2026-01-02T04:00:00Z')} />);
  expect(await screen.findByText(/Last successful call/)).toBeVisible();
  expect(screen.queryByText(/New CourtAI activity/)).toBeNull();
  fireEvent.focus(window);
  expect(await screen.findByText(/New CourtAI activity/)).toBeVisible();
  await act(async () => {
    fireEvent.focus(window);
  });
  expect(screen.getByText(/New CourtAI activity/)).toHaveTextContent(/any chat app/);
  unmount();
});

test('a server timestamp slightly ahead of the device still counts as new activity', async () => {
  const now = Date.now();
  apiClient.get.mockResolvedValueOnce({
    data: { last_success_at: new Date(now + 5000).toISOString().replace('Z', '+00:00') },
  });
  render(<ConnectionCheck startedAt={now} />);
  expect(await screen.findByText(/New CourtAI activity/)).toBeVisible();
});

test('a delayed event appears without another click when the visitor comes back from chat', async () => {
  jest.useFakeTimers();
  try {
    mockUid = 'returning';
    const start = Date.now();
    apiClient.get
      .mockReset()
      .mockResolvedValueOnce({ data: { last_success_at: null } })
      .mockResolvedValueOnce({ data: { last_success_at: null } })
      .mockResolvedValueOnce({
        data: { last_success_at: new Date(start + 1000).toISOString().replace('Z', '+00:00') },
      });
    const { unmount } = render(<ConnectionCheck startedAt={start} />);
    await act(async () => {});
    await act(async () => {
      fireEvent.focus(window);
    });
    expect(screen.getByText(/No successful call/)).toBeVisible();
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.getByText(/New CourtAI activity/)).toBeVisible();
    unmount();
  } finally {
    jest.useRealTimers();
  }
});
