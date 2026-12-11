-- Written by hand. The web serves pages without a city at /{locale}/{segment}, the same level
-- as /{locale}/{city}, so those segments become reserved city slugs too (D-044, D-078).
-- Same function as in 0009; only the list of reserved slugs changes.
CREATE OR REPLACE FUNCTION create_tenant(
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
  IF p_slug = ANY (ARRAY[
    'tenants', 'auth', 'me', 'admin', 'ingresar', 'plataforma',
    'login', 'signup', 'registro', 'reset', 'recuperar', 'verify', 'verificar',
    'account', 'cuenta', 'about', 'acerca', 'privacy', 'privacidad', 'terms', 'terminos'
  ]) THEN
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
