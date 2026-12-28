import { act, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router-dom';
import { apiClient } from '../config';
import { mockAuth } from '../contexts/signedOutAuthFixture';
import ConnectPrompt from './ConnectPrompt';

jest.mock('../contexts/AuthContext', () => jest.requireActual('../contexts/signedOutAuthFixture'));
jest.mock('../utils/axiosConfig', () => ({ get: jest.fn() }));

const PROMPT = 'Use CourtAI in Claude or ChatGPT';
let uid = 0;

const signIn = (id = `account-${(uid += 1)}`) =>
  Object.assign(mockAuth, { currentUser: { uid: id }, isAuthenticated: true });

const answer = (data) => apiClient.get.mockResolvedValue({ data });

const show = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ConnectPrompt />
    </MemoryRouter>,
  );

// Lets a resolved status request reach the component.
const settle = () => act(async () => {});

beforeEach(() => {
  window.localStorage.clear();
  apiClient.get.mockReset();
  Object.assign(mockAuth, { currentUser: null, isAuthenticated: false });
});

test('an account that never connected sees the prompt and a link to set it up', async () => {
  signIn();
  answer({ last_success_at: null, connected: false });
  show();

  expect(await screen.findByText(PROMPT)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Set it up' })).toHaveAttribute(
    'href',
    '/connect#guide-setup',
  );
  expect(screen.getByRole('button', { name: 'Dismiss' })).toBeEnabled();
  expect(apiClient.get).toHaveBeenCalledTimes(1);
  expect(new URL(apiClient.get.mock.calls[0][0]).pathname).toBe('/api/usage/mcp-status');
});

test.each([
  ['connected', { last_success_at: null, connected: true }],
  ['a backend without the field', { last_success_at: null }],
  ['a string', { connected: 'false' }],
  ['null', { connected: null }],
  ['no body', null],
])('nothing shows for %s', async (_, data) => {
  signIn();
  answer(data);
  show();
  await settle();

  expect(apiClient.get).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(PROMPT)).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a failed request shows nothing, not an error', async () => {
  signIn();
  apiClient.get.mockRejectedValue(new Error('Network Error'));
  show();
  await settle();

  expect(apiClient.get).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toBe('');
});

test('a signed-out visitor sends no request and sees nothing', async () => {
  answer({ connected: false });
  show();
  await settle();

  expect(apiClient.get).not.toHaveBeenCalled();
  expect(screen.queryByText(PROMPT)).toBeNull();
});

test.each(['/connect', '/connect/'])('the Connect page does not show it at %s', async (path) => {
  signIn();
  answer({ connected: false });
  show(path);
  await settle();

  expect(screen.queryByText(PROMPT)).toBeNull();
});

test('a dismissal holds after a reload and sends no further request', async () => {
  signIn('dismisser');
  answer({ connected: false });
  const { unmount } = show();
  fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));

  expect(screen.queryByText(PROMPT)).toBeNull();
  unmount();
  apiClient.get.mockClear();

  show();
  await settle();
  expect(screen.queryByText(PROMPT)).toBeNull();
  expect(apiClient.get).not.toHaveBeenCalled();
});

test('a dismissal belongs to the account that made it', async () => {
  signIn('first');
  answer({ connected: false });
  const { rerender } = show();
  fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));

  signIn('second');
  rerender(
    <MemoryRouter>
      <ConnectPrompt />
    </MemoryRouter>,
  );
  expect(await screen.findByText(PROMPT)).toBeVisible();
});

test('nothing shows while the answer is pending', async () => {
  signIn();
  let reply;
  apiClient.get.mockReturnValue(new Promise((resolve) => (reply = resolve)));
  show();
  await settle();
  expect(screen.queryByText(PROMPT)).toBeNull();

  reply({ data: { connected: false } });
  expect(await screen.findByText(PROMPT)).toBeVisible();
});

test('coming back from the Connect page after connecting does not show it again', async () => {
  signIn();
  answer({ connected: false });
  render(
    <MemoryRouter>
      <ConnectPrompt />
      <Link to="/matchups">Back to Matchups</Link>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('link', { name: 'Set it up' }));
  expect(screen.queryByText(PROMPT)).toBeNull();

  answer({ connected: true });
  fireEvent.click(screen.getByRole('link', { name: 'Back to Matchups' }));
  expect(screen.queryByText(PROMPT)).toBeNull();
  await settle();
  expect(screen.queryByText(PROMPT)).toBeNull();
});

test('coming back from the Connect page without connecting shows it again', async () => {
  signIn();
  answer({ connected: false });
  render(
    <MemoryRouter>
      <ConnectPrompt />
      <Link to="/matchups">Back to Matchups</Link>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('link', { name: 'Set it up' }));
  expect(screen.queryByText(PROMPT)).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: 'Back to Matchups' }));

  expect(await screen.findByText(PROMPT)).toBeVisible();
});

test('an answer asked for before a Connect visit is ignored after it', async () => {
  signIn();
  let replyLate;
  apiClient.get.mockReturnValueOnce(new Promise((resolve) => (replyLate = resolve)));
  render(
    <MemoryRouter>
      <ConnectPrompt />
      <Link to="/connect">Connect</Link>
      <Link to="/matchups">Back to Matchups</Link>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('link', { name: 'Connect' }));
  answer({ connected: true });
  fireEvent.click(screen.getByRole('link', { name: 'Back to Matchups' }));
  await settle();
  replyLate({ data: { connected: false } });
  await settle();

  expect(screen.queryByText(PROMPT)).toBeNull();
});

test('moving between other pages reads the status once', async () => {
  signIn();
  answer({ connected: false });
  render(
    <MemoryRouter>
      <ConnectPrompt />
      <Link to="/matchups">Matchups</Link>
    </MemoryRouter>,
  );
  await screen.findByText(PROMPT);
  fireEvent.click(screen.getByRole('link', { name: 'Matchups' }));
  await settle();

  expect(screen.getByText(PROMPT)).toBeVisible();
  expect(apiClient.get).toHaveBeenCalledTimes(1);
});

test('storage that throws still shows the prompt and lets it be dismissed', async () => {
  const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('SecurityError');
  });
  const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('QuotaExceededError');
  });
  try {
    signIn();
    answer({ connected: false });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(PROMPT)).toBeNull();
  } finally {
    getItem.mockRestore();
    setItem.mockRestore();
  }
});
