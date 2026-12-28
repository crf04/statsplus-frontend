import { act, renderHook } from '@testing-library/react';
import { apiClient } from '../config';
import { mockAuth } from '../contexts/signedOutAuthFixture';
import useConnectVisit from './useConnectVisit';

jest.mock('../contexts/AuthContext', () => jest.requireActual('../contexts/signedOutAuthFixture'));
jest.mock('../utils/axiosConfig', () => ({ post: jest.fn() }));

const posts = () => apiClient.post.mock.calls.map(([url]) => new URL(url).pathname);

beforeEach(() => {
  mockAuth.currentUser = null;
  apiClient.post.mockReset().mockResolvedValue({ status: 204 });
});

test('a signed-in visit is reported once, however often the page renders', () => {
  mockAuth.currentUser = { uid: 'reader' };
  const { rerender } = renderHook(() => useConnectVisit());
  rerender();
  expect(posts()).toEqual(['/api/usage/connect-viewed']);
  // No body, and tied to this account so a later sign-in cannot send it.
  expect(apiClient.post.mock.calls[0].slice(1)).toEqual([undefined, { expectedUserId: 'reader' }]);
});

test('a signed-out visit is not reported until the visitor signs in', () => {
  const { rerender } = renderHook(() => useConnectVisit());
  expect(posts()).toEqual([]);

  mockAuth.currentUser = { uid: 'reader' };
  rerender();
  expect(posts()).toEqual(['/api/usage/connect-viewed']);
});

test('a failed report is silent', async () => {
  mockAuth.currentUser = { uid: 'reader' };
  const unhandled = jest.fn();
  process.on('unhandledRejection', unhandled);
  apiClient.post.mockRejectedValue(new Error('Network Error'));
  renderHook(() => useConnectVisit());
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  process.off('unhandledRejection', unhandled);
  expect(unhandled).not.toHaveBeenCalled();
});
