-- Written by hand: Drizzle does not manage functions.
-- andavibe_app keeps only SELECT on tenants. It writes through these three functions, owned by
-- the migrator, each one touching only its columns (D-050). Who may call them is decided by
-- the API: superadmin for create_tenant and update_tenant, city admin for the settings.
-- A bad input raises SQLSTATE 22023 with the field as MESSAGE and the reason as DETAIL.
-- A null parameter in the update functions leaves that column as it is.
CREATE FUNCTION create_tenant(
  p_slug text,
  p_name text,
  p_timezone text,
  p_default_locale text,
  p_locales text[],
  p_center_lng double precision,
  p_center_lat double precision,
  p_default_zoom smallint,
  p_theme jsonb
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_slug IS NULL OR length(p_slug) NOT BETWEEN 2 AND 40
     OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'slug', DETAIL = 'invalid_format';
  END IF;
  -- Keep in sync with RESERVED_CITY_SLUGS in packages/shared; a test checks every one (D-044).
  IF p_slug = ANY (ARRAY['tenants', 'auth', 'me', 'admin', 'ingresar', 'plataforma']) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'slug', DETAIL = 'reserved';
  END IF;
  IF p_name IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'name', DETAIL = 'required';
  END IF;
  IF p_timezone IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'timezone', DETAIL = 'required';
  END IF;
  IF p_center_lng IS NULL OR p_center_lat IS NULL OR p_default_zoom IS NULL
     OR p_theme IS NULL OR p_locales IS NULL OR p_default_locale IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'settings', DETAIL = 'required';
  END IF;

  INSERT INTO tenants (slug, name, status, timezone, default_locale, locales, center,
                       default_zoom, theme)
  VALUES (p_slug, '', 'draft', 'UTC', p_default_locale, p_locales,
          ST_SetSRID(ST_MakePoint(0, 0), 4326)::geography, 1, '{}'::jsonb)
  RETURNING id INTO v_id;

  PERFORM update_tenant(v_id, p_name, NULL, p_timezone);
  PERFORM update_tenant_settings(v_id, p_theme, p_center_lng, p_center_lat, p_default_zoom,
                                 NULL, NULL);
  RETURN v_id;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION update_tenant(p_id uuid, p_name text, p_status text, p_timezone text)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF p_name IS NOT NULL AND length(btrim(p_name)) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'name', DETAIL = 'invalid_length';
  END IF;
  IF p_timezone IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_timezone) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'timezone', DETAIL = 'unknown';
  END IF;
  -- The status values are checked by tenants_status_check.

  UPDATE tenants
  SET name = COALESCE(btrim(p_name), name),
      status = COALESCE(p_status, status),
      timezone = COALESCE(p_timezone, timezone),
      updated_at = now()
  WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'tenant', DETAIL = 'not_found';
  END IF;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION update_tenant_settings(
  p_id uuid,
  p_theme jsonb,
  p_center_lng double precision,
  p_center_lat double precision,
  p_default_zoom smallint,
  p_locales text[],
  p_default_locale text
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  -- The shape of the theme is checked with tenantThemeSchema in the API (D-024).
  IF p_theme IS NOT NULL AND jsonb_typeof(p_theme) <> 'object' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'theme', DETAIL = 'invalid';
  END IF;
  IF (p_center_lng IS NULL) <> (p_center_lat IS NULL) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'center', DETAIL = 'incomplete';
  END IF;
  IF p_center_lng IS NOT NULL
     AND (p_center_lng NOT BETWEEN -180 AND 180 OR p_center_lat NOT BETWEEN -90 AND 90) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'center', DETAIL = 'out_of_range';
  END IF;
  IF p_default_zoom IS NOT NULL AND p_default_zoom NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'defaultZoom', DETAIL = 'out_of_range';
  END IF;
  IF p_locales IS NOT NULL AND cardinality(p_locales) = 0 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'locales', DETAIL = 'required';
  END IF;
  -- Which locales are allowed, and that the default is one of them, is checked by the
  -- tenants_locales_check and tenants_default_locale_check constraints.

  UPDATE tenants
  SET theme = COALESCE(p_theme, theme),
      center = COALESCE(ST_SetSRID(ST_MakePoint(p_center_lng, p_center_lat), 4326)::geography,
                        center),
      default_zoom = COALESCE(p_default_zoom, default_zoom),
      locales = COALESCE(p_locales, locales),
      default_locale = COALESCE(p_default_locale, default_locale),
      updated_at = now()
  WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'tenant', DETAIL = 'not_found';
  END IF;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION create_tenant(text, text, text, text, text[], double precision, double precision, smallint, jsonb) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION update_tenant(uuid, text, text, text) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION update_tenant_settings(uuid, jsonb, double precision, double precision, smallint, text[], text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION create_tenant(text, text, text, text, text[], double precision, double precision, smallint, jsonb) TO andavibe_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION update_tenant(uuid, text, text, text) TO andavibe_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION update_tenant_settings(uuid, jsonb, double precision, double precision, smallint, text[], text) TO andavibe_app;
--> statement-breakpoint
-- GET /v1/admin/audit reads the global audit log; it stays append-only (D-055).
GRANT SELECT ON "admin_audit_log" TO andavibe_app;
