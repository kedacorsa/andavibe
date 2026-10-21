-- Runs once, as superuser, when the local Docker volume is created.
-- Roles and extensions need superuser, so they live here and not in migrations (D-016).
-- These passwords only work against localhost.

CREATE ROLE andavibe_migrator LOGIN PASSWORD 'migrator_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE andavibe_app LOGIN PASSWORD 'app_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;

-- Both databases are created here so they get the same extensions and grants.
CREATE DATABASE andavibe;
CREATE DATABASE andavibe_test;

-- The app and migrator roles only reach their own databases.
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;

\connect andavibe
\i /docker-entrypoint-initdb.d/andavibe/database.sql

\connect andavibe_test
\i /docker-entrypoint-initdb.d/andavibe/database.sql
