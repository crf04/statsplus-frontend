import { render, fireEvent, screen } from '@testing-library/react';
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
  check();
  expect(await screen.findByText(/No successful call recorded in the past 24 hours/)).toBeVisible();
  check();
  expect(await screen.findByText(/Couldn’t check activity/)).toBeVisible();
  check();
  expect(await screen.findByText(/Last successful call/)).toHaveTextContent('Oct 14, 2026');
  mockUid = 'two';
  rerender(<ConnectionCheck />);
  expect(screen.queryByText(/Last successful call/)).not.toBeInTheDocument();
});
