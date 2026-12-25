// Fixtures for the e2e-runner flows. They reuse the Playwright suite's
// hermetic browser contract (e2e/fixtures/courtai.js) so both runners serve
// the same `/api` answers; only the browser seam differs.
import { test as base } from '@e2e-dev/web';
import type { Browser, WebRoute } from '@e2e-dev/web';
import { expect } from 'e2e';
import type { Screen } from 'e2e';
import {
  E2E_ADMIN_STORAGE_KEY,
  E2E_AUTH_STORAGE_KEY,
  averages,
  gameLogs,
  installApiContract,
} from '../../fixtures/courtai.js';

export type SeenRequest = {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
  authorization: string | undefined;
};

// The contract's overrides receive a request shaped like Playwright's.
type ContractRequest = {
  url(): string;
  method(): string;
  headers(): Readonly<Record<string, string>>;
  postData(): string | null;
  postDataJSON(): unknown;
};
type Override =
  { status?: number; body?: unknown } | ((request: ContractRequest) => unknown | Promise<unknown>);

export type Api = {
  /** Every `/api` request the page sent, in order. */
  readonly requests: SeenRequest[];
  /** Requests to one path, optionally one method. */
  sent(path: string, method?: string): SeenRequest[];
  /** Answers listed paths differently for the rest of the test. */
  override(overrides: Record<string, Override>): Promise<void>;
};

const parseBody = (postData: string | undefined) => {
  if (!postData) return null;
  try {
    return JSON.parse(postData);
  } catch {
    return postData;
  }
};

const contractRequest = (request: WebRoute['request']): ContractRequest => ({
  url: () => request.url,
  method: () => request.method,
  headers: () => request.headers,
  postData: () => request.postData ?? null,
  postDataJSON: () => (request.postData ? JSON.parse(request.postData) : null),
});

// The slice of a Playwright Page that installApiContract touches.
const contractPage = (browser: Browser, seen: SeenRequest[]) => ({
  route: (pattern: string, handler: (route: unknown) => Promise<void>) =>
    browser.route(pattern, async (route) => {
      const url = new URL(route.request.url);
      // Each installation sees every request; record it once, in the newest.
      if (!seenRoutes.has(route)) {
        seenRoutes.add(route);
        seen.push({
          method: route.request.method,
          path: url.pathname,
          search: url.searchParams,
          body: parseBody(route.request.postData),
          authorization: route.request.headers.authorization,
        });
      }
      await handler({
        request: () => contractRequest(route.request),
        fulfill: (response: Parameters<WebRoute['fulfill']>[0]) => route.fulfill(response),
      });
    }),
});
const seenRoutes = new WeakSet<object>();

// Playwright's pageerror has no e2e counterpart, so each document records its
// own uncaught errors where the fixture can read them after the test.
const ERRORS_KEY = 'courtai:e2e-page-errors';
const recordPageErrors = (key: string) => {
  const push = (message: string) => {
    const errors = JSON.parse(window.sessionStorage.getItem(key) || '[]');
    errors.push(message);
    window.sessionStorage.setItem(key, JSON.stringify(errors));
  };
  window.addEventListener('error', (event) => push(String(event.message)));
  window.addEventListener('unhandledrejection', (event) => push(String(event.reason)));
};

const signIn = (keys: string[]) => {
  for (const key of keys) window.localStorage.setItem(key, 'true');
};

const contractFixture = (options: { waitlisted: boolean }) =>
  base.extend<{ api: Api }>({
    api: async ({ browser }, use) => {
      const requests: SeenRequest[] = [];
      const page = contractPage(browser, requests);
      await browser.addInitScript(recordPageErrors, ERRORS_KEY);
      await installApiContract(page, {}, options);
      await use({
        requests,
        sent: (path, method) =>
          requests.filter((r) => r.path === path && (!method || r.method === method)),
        override: (overrides) => installApiContract(page, overrides, options),
      });
      const errors = await browser.evaluate(
        (key: string) => JSON.parse(window.sessionStorage.getItem(key) || '[]'),
        ERRORS_KEY,
      );
      expect(errors, 'The page should not throw uncaught errors').toEqual([]);
    },
  });

const withContract = contractFixture({ waitlisted: false });

/** A visitor with no session; `/api` is the hermetic contract. */
export const signedOutTest = withContract;

/** A signed-in reader through the development auth adapter. */
export const signedInTest = withContract.extend<{ signedIn: true }>({
  signedIn: async ({ browser }, use) => {
    await browser.addInitScript(signIn, [E2E_AUTH_STORAGE_KEY]);
    await use(true);
  },
});

/** Signed in, but every authenticated `/api` route answers with the `waitlisted` refusal. */
export const waitlistedTest = contractFixture({ waitlisted: true }).extend<{ signedIn: true }>({
  signedIn: async ({ browser }, use) => {
    await browser.addInitScript(signIn, [E2E_AUTH_STORAGE_KEY]);
    await use(true);
  },
});

/** A signed-in administrator. */
export const adminTest = withContract.extend<{ signedIn: true }>({
  signedIn: async ({ browser }, use) => {
    await browser.addInitScript(signIn, [E2E_AUTH_STORAGE_KEY, E2E_ADMIN_STORAGE_KEY]);
    await use(true);
  },
});

/**
 * Freezes the current time at one instant before the app runs, as Playwright's
 * `page.clock.setFixedTime` did: `new Date()`, `Date()` and `Date.now()`, and
 * the implicit now of `Intl.DateTimeFormat#format()` and `#formatToParts()`
 * (called with no date). Timers keep running. The web engine exposes init
 * scripts rather than a clock. Call it before `app.open`.
 */
export const freezeClock = (browser: Browser, iso: string) =>
  browser.addInitScript((frozenIso: string) => {
    const RealDate = Date;
    const instant = RealDate.parse(frozenIso);
    window.Date = new Proxy(RealDate, {
      construct: (target, args) => Reflect.construct(target, args.length ? args : [instant]),
      apply: () => new RealDate(instant).toString(),
      get: (target, key) => (key === 'now' ? () => instant : Reflect.get(target, key)),
    });
    const proto = Intl.DateTimeFormat.prototype;
    const formatGetter = Object.getOwnPropertyDescriptor(proto, 'format')?.get;
    if (formatGetter) {
      Object.defineProperty(proto, 'format', {
        configurable: true,
        get() {
          const bound = formatGetter.call(this);
          return (date?: Date | number) => bound(date === undefined ? instant : date);
        },
      });
    }
    const formatToParts = proto.formatToParts;
    proto.formatToParts = function (this: Intl.DateTimeFormat, date?: Date | number) {
      return formatToParts.call(this, date === undefined ? instant : date);
    };
  }, iso);

/** True when the document scrolls sideways. */
export const overflowsHorizontally = (browser: Browser) =>
  browser.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

/**
 * Game logs for an override: the first logged game scored 31, the second 27, and
 * `game_filter=1` keeps only the first, so the cells tell the Filter Sets apart.
 */
export const lastOneGame = (request: { url(): string }) => ({
  game_logs:
    new URL(request.url()).searchParams.get('game_filter') === '1'
      ? gameLogs.slice(0, 1)
      : gameLogs,
  averages: [averages],
  season_averages: [averages],
  season_game_count: gameLogs.length,
});

export const setLastNGames = async (screen: Screen, games: string) => {
  const panel = screen.getByTestId('filter-panel');
  const field = screen.getByLabel('Last N games');
  if (!(await field.isVisible()))
    await panel.getByRole('button', '+ Last N games most recent only').tap();
  await field.fill(games);
  await screen.getByRole('button', { name: /^Apply/ }).tap();
};
