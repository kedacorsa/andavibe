-- Format and size, confirmed with Cloudinary on register (D-038). Rows that already exist,
-- such as the seed's test media, get jpg and 0 bytes; the defaults go away right after,
-- so every new row has to state its real values.
ALTER TABLE "media" ADD COLUMN "format" text NOT NULL DEFAULT 'jpg';--> statement-breakpoint
ALTER TABLE "media" ALTER COLUMN "format" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "media" ADD COLUMN "bytes" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "media" ALTER COLUMN "bytes" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_format_check" CHECK ("media"."format" IN ('jpg', 'png', 'webp'));--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_bytes_check" CHECK ("media"."bytes" BETWEEN 0 AND 10485760);
