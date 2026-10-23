ALTER TABLE "places" ALTER COLUMN "category_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "places" ALTER COLUMN "location" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_complete_unless_draft_check" CHECK ("places"."status" = 'draft' OR ("places"."category_id" IS NOT NULL AND "places"."location" IS NOT NULL));