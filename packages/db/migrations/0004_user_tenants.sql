-- Written by hand: Drizzle does not manage functions.
-- The cities a user works in, with their role, for sign-in and GET /v1/me (D-015).
-- SECURITY INVOKER, so RLS applies: the API calls it with only app.user_id set, and the
-- own_memberships policy returns that user's rows and nobody else's.
CREATE FUNCTION user_tenants(p_user_id uuid)
RETURNS TABLE (tenant_id uuid, slug text, name text, role text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT t.id, t.slug, t.name, m.role
  FROM memberships m
  JOIN tenants t ON t.id = m.tenant_id
  WHERE m.user_id = p_user_id
  ORDER BY t.slug
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION user_tenants(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION user_tenants(uuid) TO andavibe_app;
