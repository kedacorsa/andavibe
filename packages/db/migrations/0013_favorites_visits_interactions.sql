CREATE TABLE "favorites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "favorites_tenant_user_target_unique" UNIQUE("tenant_id","user_id","target_type","target_id"),
	CONSTRAINT "favorites_target_type_check" CHECK ("favorites"."target_type" IN ('place', 'route', 'event'))
);
--> statement-breakpoint
ALTER TABLE "favorites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "interactions_daily" (
	"tenant_id" uuid NOT NULL,
	"day" date NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "interactions_daily_pk" PRIMARY KEY("tenant_id","day","target_type","target_id","kind"),
	CONSTRAINT "interactions_daily_target_type_check" CHECK ("interactions_daily"."target_type" IN ('place', 'route', 'event')),
	CONSTRAINT "interactions_daily_kind_check" CHECK ("interactions_daily"."kind" IN ('view', 'directions', 'save', 'share', 'open_source')),
	CONSTRAINT "interactions_daily_count_check" CHECK ("interactions_daily"."count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "interactions_daily" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"place_id" uuid NOT NULL,
	"visited_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "visits_tenant_user_place_unique" UNIQUE("tenant_id","user_id","place_id")
);
--> statement-breakpoint
ALTER TABLE "visits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interactions_daily" ADD CONSTRAINT "interactions_daily_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_place_fk" FOREIGN KEY ("tenant_id","place_id") REFERENCES "public"."places"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "favorites" AS PERMISSIVE FOR ALL TO public USING ("favorites"."tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("favorites"."tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "own_rows" ON "favorites" AS RESTRICTIVE FOR ALL TO public USING ("favorites"."user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid) WITH CHECK ("favorites"."user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "interactions_daily" AS PERMISSIVE FOR ALL TO public USING ("interactions_daily"."tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("interactions_daily"."tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "visits" AS PERMISSIVE FOR ALL TO public USING ("visits"."tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("visits"."tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "own_rows" ON "visits" AS RESTRICTIVE FOR ALL TO public USING ("visits"."user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid) WITH CHECK ("visits"."user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
-- Written by hand. Drizzle does not generate FORCE or GRANT statements.
-- FORCE extends the policies to the table owner, as on every city table (control 4).
ALTER TABLE "favorites" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "visits" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "interactions_daily" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Favorites and visits are added and removed, never edited.
GRANT SELECT, INSERT, DELETE ON "favorites", "visits" TO andavibe_app;--> statement-breakpoint
-- The flush writes each day's total; counts are never deleted by the API (D-082).
GRANT SELECT, INSERT, UPDATE ON "interactions_daily" TO andavibe_app;
