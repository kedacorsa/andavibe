-- Runs once, as superuser, when the local Docker volume is created.
-- Roles and extensions need superuser, so they live here and not in migrations (D-016).
-- These passwords only work against localhost.

CREATE ROLE andavibe_migrator LOGIN PASSWORD 'migrator_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE andavibe_app LOGIN PASSWORD 'app_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;

-- All databases are created here so they get the same extensions and grants.
-- andavibe_test is for packages/db tests, andavibe_api_test for apps/api tests (D-032).
CREATE DATABASE andavibe;
CREATE DATABASE andavibe_test;
CREATE DATABASE andavibe_api_test;

-- The app and migrator roles only reach their own databases.
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;

\connect andavibe
\i /docker-entrypoint-initdb.d/andavibe/database.sql

\connect andavibe_test
\i /docker-entrypoint-initdb.d/andavibe/database.sql

\connect andavibe_api_test
\i /docker-entrypoint-initdb.d/andavibe/database.sql
