// Runs the test files in parallel (each is its own Node process) and prints one line per file, then the output of any
// that failed. `node scripts/test.mjs feed rings` runs only those. TEST_JOBS sets how many run at once.
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';

const all = fs
  .readdirSync('tests')
  .filter((f) => f.endsWith('.test.mjs'))
  .map((f) => f.slice(0, -'.test.mjs'.length));
const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !all.includes(name));
if (unknown.length) {
  console.error(`No such test: ${unknown.join(', ')}. Available: ${all.join(', ')}.`);
  process.exit(2);
}
// The slowest files start first, so the run is not left waiting for one of them at the end.
const SLOW = [
  'structure',
  'seam-screw',
  'integration',
  'feed',
  'largest-dish',
  'plates',
  'stiffeners',
  'rim-support',
  'zscale',
];
const rank = (name) => (SLOW.includes(name) ? SLOW.indexOf(name) : SLOW.length);
const queue = (wanted.length ? wanted : all).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
const jobs = Math.max(1, Number(process.env.TEST_JOBS) || Math.min(os.availableParallelism(), 8));
const started = Date.now();
const failed = [];

function run(name) {
  return new Promise((resolve) => {
    const t = Date.now();
    const child = spawn(process.execPath, [`tests/${name}.test.mjs`]);
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (output += chunk));
    child.on('close', (code, signal) => {
      const ok = code === 0;
      console.log(`${ok ? 'pass' : 'FAIL'}  ${name.padEnd(14)} ${((Date.now() - t) / 1000).toFixed(1).padStart(6)} s`);
      if (!ok) failed.push({ name, output: output + (signal ? `\nKilled by ${signal}.` : '') });
      resolve();
    });
  });
}
await Promise.all(
  Array.from({ length: jobs }, async () => {
    while (queue.length) await run(queue.shift());
  }),
);
for (const { name, output } of failed) console.log(`\n--- ${name} ---\n${output.trimEnd()}`);
console.log(
  `\n${failed.length ? `${failed.length} failed` : 'All passed'} in ${((Date.now() - started) / 1000).toFixed(0)} s.`,
);
process.exit(failed.length ? 1 : 0);
