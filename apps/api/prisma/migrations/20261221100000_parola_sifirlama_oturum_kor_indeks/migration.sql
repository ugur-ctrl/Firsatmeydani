-- Aşama 6a: parola sıfırlama jetonu (yalnız özet), kör indeks anahtar sürümü (PII anahtar rotasyonu).
-- AlterTable
ALTER TABLE "booking" ADD COLUMN     "contact_email_hash_version" SMALLINT;

-- CreateTable
CREATE TABLE "password_reset_token" (
    "id" VARCHAR(40) NOT NULL,
    "user_id" VARCHAR(40) NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),

    CONSTRAINT "password_reset_token_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_token_token_hash_key" ON "password_reset_token"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_token_user_id_idx" ON "password_reset_token"("user_id");

-- CreateIndex
CREATE INDEX "booking_contact_email_hash_version_idx" ON "booking"("contact_email_hash_version");

-- AddForeignKey
ALTER TABLE "password_reset_token" ADD CONSTRAINT "password_reset_token_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Elle eklenen kısıtlar: jeton ömrü pozitif ve en çok 1 saat (uygulama 30 dk kullanır); kullanım anı geçerlilik içinde.
ALTER TABLE "password_reset_token" ADD CONSTRAINT "password_reset_token_ttl_chk"
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '1 hour');
ALTER TABLE "password_reset_token" ADD CONSTRAINT "password_reset_token_used_chk"
  CHECK (used_at IS NULL OR used_at >= created_at);
