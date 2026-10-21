/** No defaults on purpose: a missing variable must stop the process, never fall back (D-016). */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}
