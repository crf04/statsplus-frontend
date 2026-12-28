import { act, renderHook, waitFor } from '@testing-library/react';
import { apiClient } from '../config';
import { mockAuth } from '../contexts/signedOutAuthFixture';
import useMonthCalls from './useMonthCalls';

jest.mock('../contexts/AuthContext', () => jest.requireActual('../contexts/signedOutAuthFixture'));
jest.mock('../utils/axiosConfig', () => ({ get: jest.fn() }));

const settle = () => act(async () => {});
const answer = (data) => apiClient.get.mockResolvedValue({ data });

beforeEach(() => {
  // 11:30pm on December 31 in New York, already January in UTC.
  jest.useFakeTimers({ now: new Date('2027-01-01T04:30:00Z'), doNotFake: ['queueMicrotask'] });
  mockAuth.currentUser = { uid: 'reader' };
  apiClient.get.mockReset();
});
afterEach(() => jest.useRealTimers());

test.each([
  [2674, '2,674 calls in December, across all your chat apps.'],
  [1, '1 call in December, across all your chat apps.'],
  [0, '0 calls in December, across all your chat apps.'],
])('%s calls read as a sentence naming the Eastern month', async (month_calls, line) => {
  answer({ last_success_at: null, connected: true, month_calls });
  const { result } = renderHook(() => useMonthCalls());

  await waitFor(() => expect(result.current[0]).toBe(line));
  const [url, options] = apiClient.get.mock.calls[0];
  expect(new URL(url).pathname).toBe('/api/usage/mcp-status');
  // Tied to this account, so another's token cannot fetch its count.
  expect(options).toEqual({ expectedUserId: 'reader' });
});

test.each([
  ['an account that never connected', { connected: false, month_calls: 0 }],
  ['a count that could not be read', { connected: true, month_calls: null }],
  ['a backend without the field', { connected: true }],
  ['a count that is not a whole number', { connected: true, month_calls: '640' }],
  ['a negative count', { connected: true, month_calls: -1 }],
  ['no body', null],
])('nothing for %s', async (_, data) => {
  answer(data);
  const { result } = renderHook(() => useMonthCalls());
  await settle();

  expect(apiClient.get).toHaveBeenCalledTimes(1);
  expect(result.current[0]).toBeNull();
});

test('nothing when the request fails, as it does for a waitlisted account', async () => {
  apiClient.get.mockRejectedValue(new Error('Request failed with status code 403'));
  const { result } = renderHook(() => useMonthCalls());
  await settle();

  expect(apiClient.get).toHaveBeenCalledTimes(1);
  expect(result.current[0]).toBeNull();
});

test('a signed-out visitor sends no request', async () => {
  mockAuth.currentUser = null;
  const { result } = renderHook(() => useMonthCalls());
  await settle();

  expect(apiClient.get).not.toHaveBeenCalled();
  expect(result.current[0]).toBeNull();
});

test('a status read elsewhere on the page updates the count', async () => {
  answer({ connected: false, month_calls: 0 });
  const { result } = renderHook(() => useMonthCalls());
  await settle();
  expect(result.current[0]).toBeNull();

  act(() => result.current[1]({ connected: true, month_calls: 1 }));
  expect(result.current[0]).toBe('1 call in December, across all your chat apps.');
});

test('the page-load answer never replaces a newer one read elsewhere', async () => {
  let replyLate;
  apiClient.get.mockReturnValueOnce(new Promise((resolve) => (replyLate = resolve)));
  const { result } = renderHook(() => useMonthCalls());
  act(() => result.current[1]({ connected: true, month_calls: 1 }));

  replyLate({ data: { connected: false, month_calls: 0 } });
  await settle();
  expect(result.current[0]).toMatch(/^1 call in/);
});

test('signing back in starts over when the count cannot be read', async () => {
  answer({ connected: true, month_calls: 640 });
  const { result, rerender } = renderHook(() => useMonthCalls());
  await waitFor(() => expect(result.current[0]).toMatch(/^640 calls/));

  mockAuth.currentUser = null;
  rerender();
  apiClient.get.mockRejectedValue(new Error('Network Error'));
  mockAuth.currentUser = { uid: 'reader' };
  rerender();
  await settle();
  expect(result.current[0]).toBeNull();
});

test('a count never carries over to the next account', async () => {
  answer({ connected: true, month_calls: 640 });
  const { result, rerender } = renderHook(() => useMonthCalls());
  await waitFor(() => expect(result.current[0]).toMatch(/^640 calls/));

  let replyLate;
  apiClient.get.mockReturnValueOnce(new Promise((resolve) => (replyLate = resolve)));
  mockAuth.currentUser = { uid: 'second' };
  rerender();
  expect(result.current[0]).toBeNull();

  answer({ connected: true, month_calls: 3 });
  mockAuth.currentUser = { uid: 'third' };
  rerender();
  await waitFor(() => expect(result.current[0]).toMatch(/^3 calls/));
  replyLate({ data: { connected: true, month_calls: 99 } });
  await settle();
  expect(result.current[0]).toMatch(/^3 calls/);
});
