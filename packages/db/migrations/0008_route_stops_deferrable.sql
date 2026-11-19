-- Written by hand: Drizzle does not generate DEFERRABLE.
-- The order of a route's stops is checked at commit, not row by row, so PUT /routes/{id}/stops
-- can move every stop to its new position in one transaction (D-051).
ALTER TABLE "route_stops" DROP CONSTRAINT "route_stops_tenant_route_position_unique";
--> statement-breakpoint
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_tenant_route_position_unique"
  UNIQUE ("tenant_id", "route_id", "position") DEFERRABLE INITIALLY DEFERRED;
