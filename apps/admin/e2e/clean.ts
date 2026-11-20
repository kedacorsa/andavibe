import { execFileSync } from 'node:child_process';

/**
 * Before and after the walkthroughs: removes what they create from the local database,
 * with the script of packages/db (D-060). The panel never imports packages/db; this only
 * runs the same command a person would.
 */
export default function clean(): void {
  execFileSync('pnpm', ['db:clean-e2e'], {
    cwd: '../..',
    stdio: 'inherit',
    // pnpm is a .cmd on Windows.
    shell: process.platform === 'win32',
  });
}
