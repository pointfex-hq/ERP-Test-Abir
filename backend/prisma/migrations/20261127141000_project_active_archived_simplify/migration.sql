-- Drop previous status check constraint & partial unique index
ALTER TABLE "projects" DROP CONSTRAINT IF EXISTS "chk_projects_status";
DROP INDEX IF EXISTS "uq_projects_one_active_team";

-- Add archived_at column
ALTER TABLE "projects" ADD COLUMN "archived_at" TIMESTAMPTZ(3);

-- Migrate existing 6-state project statuses into ACTIVE / ARCHIVED
UPDATE "projects"
SET
  "status" = 'ARCHIVED',
  "archived_at" = COALESCE("completed_at", "cancelled_at", NOW())
WHERE "status" IN ('COMPLETED', 'CANCELLED');

UPDATE "projects"
SET
  "status" = 'ACTIVE',
  "archived_at" = NULL
WHERE "status" <> 'ARCHIVED';

-- Drop obsolete timestamp columns and update status default
ALTER TABLE "projects"
  DROP COLUMN IF EXISTS "completed_at",
  DROP COLUMN IF EXISTS "cancelled_at";

ALTER TABLE "projects" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

-- Enforce ACTIVE / ARCHIVED domain check and one active project per team
ALTER TABLE "projects" ADD CONSTRAINT "chk_projects_status" CHECK ("status" IN ('ACTIVE', 'ARCHIVED'));

CREATE UNIQUE INDEX "uq_projects_one_active_team"
ON "projects"("team_id")
WHERE "team_id" IS NOT NULL AND "status" = 'ACTIVE';
