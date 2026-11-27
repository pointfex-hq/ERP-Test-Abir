-- DropCheckConstraints (safe if already removed)
ALTER TABLE "projects" DROP CONSTRAINT IF EXISTS "chk_projects_type";
ALTER TABLE "projects" DROP CONSTRAINT IF EXISTS "chk_projects_priority";

-- DropForeignKey
ALTER TABLE "projects" DROP CONSTRAINT "projects_client_id_fkey";

-- DropIndex
DROP INDEX "idx_projects_client_id";

-- DropIndex
DROP INDEX "idx_projects_priority";

-- DropIndex
DROP INDEX "idx_projects_type";

-- AlterTable
ALTER TABLE "projects" DROP COLUMN "client_id",
DROP COLUMN "priority",
DROP COLUMN "project_type";

-- DropTable
DROP TABLE "clients";
