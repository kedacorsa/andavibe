-- Per-database setup, applied to andavibe and andavibe_test by init.sql.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
BEGIN
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO andavibe_migrator, andavibe_app', current_database());
  -- The migrator creates the drizzle schema that tracks applied migrations.
  EXECUTE format('GRANT CREATE ON DATABASE %I TO andavibe_migrator', current_database());
END
$$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO andavibe_migrator;
-- The app only uses objects; table grants come from each migration.
GRANT USAGE ON SCHEMA public TO andavibe_app;
