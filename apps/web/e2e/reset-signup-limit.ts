import { execFileSync } from 'node:child_process';

/**
 * Before the walkthroughs: the account walkthrough signs up twice per run (desktop and
 * mobile), and the API allows 5 sign-ups an hour per IP. This empties that counter in the
 * local Redis with the command a person would run; the web never touches Redis itself.
 */
export default function resetSignupLimit(): void {
  execFileSync('pnpm', ['e2e:reset-signup-limit'], {
    cwd: '../..',
    stdio: 'inherit',
    // pnpm is a .cmd on Windows.
    shell: process.platform === 'win32',
  });
}
