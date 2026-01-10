import { spawn } from 'node:child_process';

const originalEmit = process.emit.bind(process);
process.emit = function (
  name: string | symbol,
  data?: unknown,
  ...args: unknown[]
): boolean {
  if (
    name === 'warning' &&
    typeof data === 'object' &&
    data !== null &&
    'name' in data &&
    'code' in data &&
    data.name === 'DeprecationWarning' &&
    data.code === 'DEP0190'
  ) {
    return false;
  }
  return originalEmit(name, data, ...args);
} as typeof process.emit;

const args = process.argv.slice(2);

const vitest = spawn('pnpm', ['exec', 'vitest', ...args], {
  stdio: ['inherit', 'inherit', 'pipe'],
  cwd: process.cwd(),
  shell: true,
});

vitest.stderr?.on('data', (data: Buffer) => {
  const output = data.toString();

  if (
    output.includes('Sourcemap for') &&
    output.includes('node_modules') &&
    output.includes('points to missing source files')
  ) {
    return;
  }

  if (
    output.includes('npm warn Unknown env config') ||
    output.includes('This will stop working in the next major version of npm')
  ) {
    return;
  }

  process.stderr.write(data);
});

vitest.on('close', (code) => {
  process.exitCode = code ?? 0;
});

vitest.on('error', (err) => {
  console.error('Failed to start vitest:', err);
  process.exitCode = 1;
});
