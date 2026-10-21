import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

// Dependency rules from docs/01-arquitectura.md. Each pattern blocks the package name
// and any relative path that reaches into the forbidden folder.
const DB = {
  regex: '^@andavibe/db(/|$)|(^|/)packages/db(/|$)|^(\.\./)+db(/|$)',
  message: 'Only apps/api may import packages/db.',
};
const appPattern = (app) => ({
  regex: `^@andavibe/${app}(/|$)|(^|/)apps/${app}(/|$)|^(\.\./)+${app}(/|$)`,
  message: 'Apps and packages never import an app.',
});
const restrict = (patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/.next/**', '**/dist/**', '**/.turbo/**', '**/coverage/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true } },
    rules: { 'no-console': 'error' },
  },
  { files: ['**/*.{js,mjs,cjs}'], ...tseslint.configs.disableTypeChecked },
  { files: ['apps/web/**'], rules: restrict([DB, appPattern('admin'), appPattern('api')]) },
  { files: ['apps/admin/**'], rules: restrict([DB, appPattern('web'), appPattern('api')]) },
  { files: ['apps/api/**'], rules: restrict([appPattern('web'), appPattern('admin')]) },
  {
    files: ['packages/shared/**', 'packages/ui/**'],
    rules: restrict([DB, appPattern('web'), appPattern('admin'), appPattern('api')]),
  },
  {
    files: ['packages/db/**'],
    rules: restrict([appPattern('web'), appPattern('admin'), appPattern('api')]),
  },
  prettier,
);
