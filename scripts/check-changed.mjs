// Affected-only inner-loop gate. `npm run check` stays the full suite and CI
// stays the authority; this runs what the current diff can break.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const lines = (text) => text.split('\n').filter(Boolean);

const base = git('merge-base', 'origin/master', 'HEAD');
const changed = [
  ...new Set([
    ...lines(git('diff', '--name-only', base)), // committed + staged + unstaged
    ...lines(git('ls-files', '--others', '--exclude-standard')),
  ]),
]; // includes deletions: removing a file can break the app too

const present = changed.filter(existsSync);
const specs = present.filter((f) => /^e2e\/specs\/[^/]+\.spec\.js$/.test(f));
const flows = present.filter((f) => /^e2e\/flows\/[^/]+\.e2e\.ts$/.test(f));
const bridge = changed.some((f) => f.startsWith('e2e/bridge/'));
// Anything that is not docs, CI config, a test file or a single spec/flow can
// change what the app or the test harness does, so it earns the critical subset.
const isolated = (f) =>
  /\.md$/.test(f) ||
  /^(docs|\.github)\//.test(f) ||
  /\.test\.(js|jsx|mjs)$/.test(f) ||
  /^e2e\/specs\/[^/]+\.spec\.js$/.test(f) ||
  /^e2e\/flows\/[^/]+\.e2e\.ts$/.test(f);
const critical = changed.some((f) => !isolated(f));
const nonModule = changed.some((f) => !isolated(f) && !/\.(js|jsx|mjs|cjs|ts|tsx)$/.test(f));

const run = (cmd, args, env = {}) =>
  new Promise((resolve) => {
    const child = spawn(cmd, args, { env: { ...process.env, ...env }, shell: false });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out }));
  });

const summary = [];
let failed = false;
const step = async (name, cmd, args, env) => {
  const t = Date.now();
  console.log(`> ${name}`);
  const { code, out } = await run(cmd, args, env);
  if (code !== 0) {
    failed = true;
    console.log(out);
  }
  summary.push(
    `${code === 0 ? 'ok     ' : 'FAILED '} ${name} (${((Date.now() - t) / 1000).toFixed(0)}s)`,
  );
  return code === 0;
};
// Resolves to a release function once this machine's gate slot is free. The
// helper also frees the slot when this process dies, because its stdin closes.
const takeSlot = () =>
  new Promise((resolve) => {
    const helper = spawn('python3', ['scripts/gate-slot.py'], {
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    // Without python3, or when the helper fails, run without the slot.
    helper.once('error', () => resolve(() => {}));
    helper.once('exit', () => resolve(() => {}));
    helper.stdout.once('data', () => resolve(() => helper.stdin.end()));
  });
const skip = (name, why) => summary.push(`skipped ${name}: ${why}`);

console.log(`merge base ${base.slice(0, 7)}, ${changed.length} changed file(s)`);

for (const [name, command, args] of [
  ['eslint --cache', 'npx', ['eslint', '--cache', '.']],
  ['check-colors', 'node', ['scripts/theme/check-colors.mjs']],
  ['tokenize --check', 'node', ['scripts/theme/tokenize.mjs', '--check']],
  ['light-tails --check', 'node', ['scripts/theme/light-tails.mjs', '--check']],
  ['format:check', 'npm', ['run', '--silent', 'format:check']],
  ['typecheck:e2e', 'npm', ['run', '--silent', 'typecheck:e2e']],
  ['build', 'npm', ['run', '--silent', 'build']],
]) {
  await step(name, command, args);
  if (failed) break;
}

const releaseSlot = failed ? () => {} : await takeSlot();

if (!failed) {
  // Jest's changedSince follows imports only. Tests also read files such as
  // vercel.json and index.html from disk, so any other runtime file change runs
  // the whole (fast) suite.
  if (nonModule)
    await step('jest (full: a non-module file changed)', 'npx', ['jest', '--ci'], {
      TZ: 'Asia/Tokyo',
    });
  else
    await step(
      `jest --changedSince=${base.slice(0, 7)}`,
      'npx',
      ['jest', '--ci', `--changedSince=${base}`, '--passWithNoTests'],
      { TZ: 'Asia/Tokyo' },
    );
}

if (!failed) {
  // Serial on purpose: overlapping Playwright and e2e flows starved each other
  // locally and made the @critical specs time out.
  if (specs.length)
    await step(`playwright ${specs.length} changed spec(s)`, 'npx', [
      'playwright',
      'test',
      ...specs,
    ]);
  else skip('playwright changed specs', 'no e2e/specs changes');
  if (critical)
    await step('playwright @critical', 'npx', ['playwright', 'test', '--grep', '@critical']);
  else skip('playwright @critical', 'only docs, CI or individual test files changed');
  releaseSlot(); // the flows below run two workers, so they can overlap another gate
  if (changed.some((f) => f.startsWith('scripts/theme/')))
    await step('theme tooling tests', 'npm', ['run', '--silent', 'test:theme']);
  else skip('theme tooling tests', 'no scripts/theme changes');
  if (bridge) await step('fixture bridge tests', 'node', ['--test', 'e2e/bridge/server.test.mjs']);
  else skip('fixture bridge tests', 'no e2e/bridge changes');
  if (flows.length)
    await step(`e2e flows ${flows.length} changed file(s)`, 'npx', [
      'e2e',
      'run',
      '--exclude-tag',
      'agent',
      ...flows,
    ]);
  else skip('e2e changed flows', 'no e2e/flows changes');
  if (critical)
    await step('e2e flows critical', 'npx', [
      'e2e',
      'run',
      '--tag',
      'critical',
      '--exclude-tag',
      'agent',
    ]);
  else skip('e2e flows critical', 'only docs, CI or individual test files changed');
}

console.log(`\ncheck:changed summary\n${summary.join('\n')}`);
console.log(failed ? '\nFAILED' : '\nPASSED (CI runs the full `npm run check` suite)');
process.exit(failed ? 1 : 0);
