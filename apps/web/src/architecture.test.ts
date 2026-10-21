import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Sprint 0 criterion: this app does not build if it imports packages/db (docs/01-arquitectura.md).
const appRoot = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = join(appRoot, '..', '..');
// Never written to disk. A .js path keeps ESLint off type-aware parsing; the rule matches any file in the app.
const probeFile = join(appRoot, 'src', 'boundary-probe.js');

const FORBIDDEN_IMPORTS = [
  '@andavibe/db',
  '@andavibe/db/src/client',
  '../../../packages/db/src/client',
];

// The first ESLint run loads the config and TypeScript cold, which can take seconds under load.
describe('architecture boundaries', { timeout: 30_000 }, () => {
  it.each(FORBIDDEN_IMPORTS)('ESLint rejects importing %s', async (specifier) => {
    const eslint = new ESLint({ cwd: repoRoot });
    const [result] = await eslint.lintText(`import '${specifier}';\n`, { filePath: probeFile });

    expect(result?.messages.map((message) => message.ruleId)).toContain('no-restricted-imports');
  });

  it('TypeScript cannot resolve @andavibe/db from this app', () => {
    const config: unknown = ts.readConfigFile(join(appRoot, 'tsconfig.json'), (path) =>
      ts.sys.readFile(path),
    ).config;
    const { options } = ts.parseJsonConfigFileContent(config, ts.sys, appRoot);
    const resolve = (name: string) =>
      ts.resolveModuleName(name, join(appRoot, 'src', 'probe.ts'), options, ts.sys).resolvedModule;

    // react proves the resolver works; @andavibe/db must stay out of reach.
    expect(resolve('react')).toBeDefined();
    expect(resolve('@andavibe/db')).toBeUndefined();
  });

  it('does not declare @andavibe/db as a dependency', () => {
    const pkg = JSON.parse(readFileSync(join(appRoot, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };

    expect({ ...pkg.dependencies, ...pkg.devDependencies }).not.toHaveProperty('@andavibe/db');
  });
});
