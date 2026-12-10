import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Every visible text comes from the message files (CLAUDE.md, rule 3). This finds letters
// written straight into JSX, and in the attributes people read: alt, title, aria-label,
// placeholder.
const srcRoot = fileURLToPath(new URL('.', import.meta.url));
const READ_ATTRIBUTES = new Set(['alt', 'title', 'aria-label', 'placeholder']);
// The brand is a name, the same in every language.
const ALLOWED = new Set(['AndaVibe']);

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx') ? [path] : [];
  });
}

function hardcodedTexts(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      const text = node.text.trim();
      if (/\p{L}/u.test(text) && !ALLOWED.has(text)) found.push(text);
    }
    if (ts.isJsxAttribute(node) && READ_ATTRIBUTES.has(node.name.getText(source))) {
      const value = node.initializer;
      if (value && ts.isStringLiteral(value) && /\p{L}/u.test(value.text)) found.push(value.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('visible text', () => {
  it('comes from the message files, never from a component', () => {
    const offenders = tsxFiles(srcRoot).flatMap((file) =>
      hardcodedTexts(file).map((text) => `${relative(srcRoot, file)}: ${text}`),
    );
    expect(offenders).toEqual([]);
  });

  it('scans the components of the app, so the check is not empty', () => {
    expect(tsxFiles(srcRoot).length).toBeGreaterThan(10);
  });
});
