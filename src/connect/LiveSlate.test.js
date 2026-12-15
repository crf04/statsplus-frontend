import { render, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { apiClient } from '../config';
import LiveSlate from './LiveSlate';

jest.mock('../utils/axiosConfig', () => ({ get: jest.fn() }));

afterEach(() => jest.useRealTimers());

test('retry a failed slate, name the fallback day and explain the available matchup', async () => {
  jest.useFakeTimers({ now: new Date('2026-04-09T16:00:00Z'), advanceTimers: true });
  apiClient.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    data: {
      slate_date: '2026-04-10',
      games: [],
      spotlight: {
        best: {
          game_id: '1',
          canonical_id: 3,
          name: 'Kel’el Ware',
          tricode: 'MIA',
          opponent: 'WAS',
          season_scoring: 11,
          value: 0.11,
          reason: null,
        },
        toughest: null,
      },
    },
  });
  render(
    <MemoryRouter>
      <LiveSlate />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Kel’el Ware')).toBeVisible();
  expect(screen.getByText(/Alternate game day · Friday, April 10, 2026/)).toBeVisible();
  expect(screen.getByText('+11.0%')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Explore this slate' })).toHaveAttribute(
    'href',
    '/matchups?date=2026-04-10',
  );
  expect(screen.queryByText('Toughest')).not.toBeInTheDocument();
});
