import { defineConfig } from 'drizzle-kit';

// Only used to generate SQL from the schema. Every generated file is reviewed by hand,
// and the RLS, FORCE and GRANT statements are appended manually (docs/02-modelo-de-datos.md).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './migrations',
});
