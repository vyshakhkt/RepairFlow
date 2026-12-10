ALTER TABLE "appointments"
  ADD COLUMN "requested_starts_at" TIMESTAMPTZ,
  ADD COLUMN "requested_ends_at" TIMESTAMPTZ;

ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_reschedule_interval" CHECK (
    ("requested_starts_at" IS NULL AND "requested_ends_at" IS NULL)
    OR ("requested_starts_at" IS NOT NULL AND "requested_ends_at" IS NOT NULL AND "requested_ends_at" > "requested_starts_at")
  );
