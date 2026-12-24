/** @jest-environment node */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Directory clones need APFS. Elsewhere the script is plain `npm ci`.
const onMac = process.platform === 'darwin' ? test : test.skip;
let home;

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'bootstrap-'));
  fs.mkdirSync(path.join(home, 'bin'));
  // Stands in for npm: installs one package and records that it ran.
  fs.writeFileSync(
    path.join(home, 'bin/npm'),
    '#!/bin/sh\nmkdir -p node_modules/pkg && cp package-lock.json node_modules/pkg/lock && echo "$*" >> "$HOME/npm.log"\n',
    { mode: 0o755 },
  );
});

afterEach(() => fs.rmSync(home, { recursive: true }));

const checkout = (name, lock) => {
  const root = path.join(home, name);
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'bootstrap.py'), path.join(root, 'scripts/bootstrap.py'));
  fs.writeFileSync(path.join(root, 'package.json'), '{}');
  fs.writeFileSync(path.join(root, 'package-lock.json'), lock);
  return root;
};
const bootstrap = (root) =>
  execFileSync('python3', [path.join(root, 'scripts/bootstrap.py')], {
    env: { ...process.env, HOME: home, PATH: `${home}/bin:${process.env.PATH}` },
  });
const installed = (root) => fs.readFileSync(path.join(root, 'node_modules/pkg/lock'), 'utf8');
const npmRuns = () => fs.readFileSync(path.join(home, 'npm.log'), 'utf8');

test('the first checkout installs with npm ci', () => {
  const root = checkout('first', 'lock A');
  bootstrap(root);

  expect(npmRuns()).toBe('ci --include=dev\n');
  expect(installed(root)).toBe('lock A');
}, 30_000);

onMac(
  'a checkout with the same lock file gets its own copy without npm',
  () => {
    const [first, second, third] = ['first', 'second', 'third'].map((n) => checkout(n, 'lock A'));
    bootstrap(first);
    fs.writeFileSync(path.join(first, 'node_modules/pkg/lock'), 'edited in first');
    fs.mkdirSync(path.join(second, 'node_modules/leftover'), { recursive: true });
    bootstrap(second);
    fs.writeFileSync(path.join(second, 'node_modules/pkg/lock'), 'edited in second');
    bootstrap(third);

    expect(npmRuns()).toBe('ci --include=dev\n');
    expect(fs.readdirSync(path.join(second, 'node_modules'))).toEqual(['pkg']);
    expect(installed(first)).toBe('edited in first');
    expect(installed(third)).toBe('lock A');
  },
  30_000,
);

test('a checkout with another lock file runs npm ci again', () => {
  bootstrap(checkout('first', 'lock A'));
  const other = checkout('other', 'lock B');
  bootstrap(other);

  expect(npmRuns()).toBe('ci --include=dev\nci --include=dev\n');
  expect(installed(other)).toBe('lock B');
}, 30_000);

onMac(
  'a stored copy that cannot be cloned falls back to npm ci',
  () => {
    bootstrap(checkout('first', 'lock A'));
    const store = path.join(home, 'Library/Caches/statsplus-frontend/node_modules');
    const [entry] = fs.readdirSync(store);
    fs.rmSync(path.join(store, entry), { recursive: true });
    fs.symlinkSync('/dev', path.join(store, entry)); // clonefile refuses another volume
    const second = checkout('second', 'lock A');
    bootstrap(second);

    expect(installed(second)).toBe('lock A');
    expect(fs.readdirSync(second).filter((name) => name.startsWith('node_modules'))).toEqual([
      'node_modules',
    ]);
  },
  30_000,
);
