/** @jest-environment node */
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');

const SCRIPT = path.join(__dirname, 'gate-slot.py');
let directory;
let helpers;

beforeEach(() => {
  directory = mkdtempSync(path.join(tmpdir(), 'gate-slot-'));
  helpers = [];
});

afterEach(() => {
  helpers.forEach((helper) => helper.kill('SIGKILL'));
  rmSync(directory, { recursive: true });
});

const start = (lock = path.join(directory, 'lock')) => {
  const helper = spawn('python3', [SCRIPT, lock]);
  helpers.push(helper);
  helper.ready = new Promise((resolve) => {
    helper.stdout.once('data', (data) => resolve(String(data).trim()));
  });
  helper.message = new Promise((resolve) => {
    helper.stderr.once('data', (data) => resolve(String(data)));
  });
  return helper;
};

test('a second gate waits until the first one closes the helper', async () => {
  const first = start();
  expect(await first.ready).toBe('ready');

  const second = start();
  let started = false;
  second.ready.then(() => {
    started = true;
  });
  expect(await second.message).toContain(`(pid ${first.pid}, since `);
  expect(started).toBe(false);

  first.stdin.end();
  expect(await second.ready).toBe('ready');
}, 30_000);

test('a gate that cannot open the lock file starts without the slot', async () => {
  const only = start(path.join(directory, 'missing', 'lock'));

  expect(await only.message).toContain('running without it');
  expect(await only.ready).toBe('ready');
}, 30_000);
