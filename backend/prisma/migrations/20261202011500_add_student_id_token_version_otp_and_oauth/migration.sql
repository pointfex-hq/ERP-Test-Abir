-- AlterTable
ALTER TABLE "users" ADD COLUMN     "student_id" VARCHAR(50),
ADD COLUMN     "token_version" INTEGER NOT NULL DEFAULT 1;

-- Backfill numeric Student IDs from @seu.edu.bd emails for non-protected accounts
UPDATE "users"
SET "student_id" = split_part("email", '@', 1)
WHERE LOWER("email") ~ '^[0-9]+@seu\.edu\.bd$'
  AND "student_id" IS NULL
  AND "is_protected" = false;

-- CreateTable
CREATE TABLE "password_reset_otps" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "otp_hash" VARCHAR(128) NOT NULL,
    "reset_token_hash" VARCHAR(128),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "verified_at" TIMESTAMPTZ(3),
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_otps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_exchange_codes" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "code_hash" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_exchange_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_password_reset_otps_user_created" ON "password_reset_otps"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_password_reset_otps_expires" ON "password_reset_otps"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_exchange_codes_code_hash_key" ON "oauth_exchange_codes"("code_hash");

-- CreateIndex
CREATE INDEX "idx_oauth_exchange_codes_expires" ON "oauth_exchange_codes"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "users_student_id_key" ON "users"("student_id");

-- AddForeignKey
ALTER TABLE "password_reset_otps" ADD CONSTRAINT "password_reset_otps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_exchange_codes" ADD CONSTRAINT "oauth_exchange_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
