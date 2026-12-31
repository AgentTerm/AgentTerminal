// A small test runner. `npm test` runs every tests/*.test.ts;
// `npm test -- auth` runs the suites whose name contains "auth".
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

// The tests are TypeScript. Where Node does not strip types by default, start again with the flag.
if (!process.features.typescript) {
  const flags = ['--disable-warning=ExperimentalWarning', '--experimental-strip-types'];
  const again = spawnSync(process.execPath, [...flags, ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(again.status ?? 1);
}

const filter = process.argv[2] ?? '';
const paint = (code, text) => '\x1b[' + code + 'm' + text + '\x1b[0m';
const started = performance.now();
let passed = 0;
let failed = 0;

const files = readdirSync(new URL('../tests/', import.meta.url)).filter(name => name.endsWith('.test.ts')).sort();
for (const file of files) {
  const { suite, tests } = await import('../tests/' + file);
  if (!suite.includes(filter)) continue;
  console.log('\n ' + paint(1, suite));
  for (const [name, run] of Object.entries(tests)) {
    try {
      await run();
      passed++;
      console.log('  ' + paint(32, '✓') + ' ' + name);
    } catch (error) {
      failed++;
      const detail = 'expected' in error ? 'expected ' + error.expected + ', received ' + error.actual : error.message;
      console.log('  ' + paint(31, '✗') + ' ' + name);
      console.log('      ' + paint(2, detail));
    }
  }
}

const time = Math.round(performance.now() - started);
const summary = paint(32, passed + ' passed') + (failed ? ', ' + paint(31, failed + ' failed') : '');
console.log('\n ' + summary + ' ' + paint(2, '(' + time + ' ms)') + '\n');
process.exit(failed ? 1 : 0);
