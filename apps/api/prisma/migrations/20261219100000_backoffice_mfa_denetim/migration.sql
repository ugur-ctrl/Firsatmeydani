-- AlterTable
ALTER TABLE "app_user" ADD COLUMN     "disabled_at" TIMESTAMPTZ(3),
ADD COLUMN     "mfa_enabled_at" TIMESTAMPTZ(3),
ADD COLUMN     "mfa_last_step" INTEGER,
ADD COLUMN     "mfa_pending_cipher" TEXT,
ADD COLUMN     "mfa_secret_cipher" TEXT;

-- AlterTable
ALTER TABLE "booking" ADD COLUMN     "contact_email_hash" CHAR(64);

-- AlterTable
ALTER TABLE "cancellation_request" ADD COLUMN     "decided_at" TIMESTAMPTZ(3),
ADD COLUMN     "decided_by" VARCHAR(64),
ADD COLUMN     "decision_note" VARCHAR(500);

-- AlterTable
ALTER TABLE "refresh_token" ADD COLUMN     "mfa" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "refund" ADD COLUMN     "decided_at" TIMESTAMPTZ(3),
ADD COLUMN     "decided_by" VARCHAR(64),
ADD COLUMN     "note" VARCHAR(500),
ADD COLUMN     "requested_by" VARCHAR(64);

-- CreateTable
CREATE TABLE "mfa_recovery_code" (
    "id" VARCHAR(40) NOT NULL,
    "user_id" VARCHAR(40) NOT NULL,
    "code_hash" CHAR(64) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mfa_recovery_code_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mfa_recovery_code_code_hash_key" ON "mfa_recovery_code"("code_hash");

-- CreateIndex
CREATE INDEX "mfa_recovery_code_user_id_idx" ON "mfa_recovery_code"("user_id");

-- CreateIndex
CREATE INDEX "audit_event_at_idx" ON "audit_event"("at");

-- CreateIndex
CREATE INDEX "audit_event_actor_id_at_idx" ON "audit_event"("actor_id", "at");

-- CreateIndex
CREATE INDEX "audit_event_action_at_idx" ON "audit_event"("action", "at");

-- CreateIndex
CREATE INDEX "booking_status_created_at_idx" ON "booking"("status", "created_at");

-- CreateIndex
CREATE INDEX "booking_contact_email_hash_idx" ON "booking"("contact_email_hash");

-- CreateIndex
CREATE INDEX "booking_provider_reference_idx" ON "booking"("provider_reference");

-- CreateIndex
CREATE INDEX "booking_created_at_idx" ON "booking"("created_at");

-- CreateIndex
CREATE INDEX "cancellation_request_status_created_at_idx" ON "cancellation_request"("status", "created_at");

-- CreateIndex
CREATE INDEX "payment_created_at_idx" ON "payment"("created_at");

-- CreateIndex
CREATE INDEX "refund_status_created_at_idx" ON "refund"("status", "created_at");

-- AddForeignKey
ALTER TABLE "mfa_recovery_code" ADD CONSTRAINT "mfa_recovery_code_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------------------------------
-- Elle eklenen kısıtlar (Aşama 5a)
-- ---------------------------------------------------------------------------------------------------

-- Personel iadesi onay akışı: AWAITING_APPROVAL → PENDING (onay) | REJECTED (ret).
ALTER TABLE "refund" DROP CONSTRAINT "refund_chk";
ALTER TABLE "refund" ADD CONSTRAINT "refund_chk"
  CHECK ("amount_minor" > 0
         AND "status" IN ('AWAITING_APPROVAL', 'PENDING', 'SUCCEEDED', 'FAILED', 'REJECTED'));
-- Dört göz: iadeyi onaylayan/reddeden, talep edenle aynı kişi olamaz.
ALTER TABLE "refund" ADD CONSTRAINT "refund_four_eyes_chk"
  CHECK ("requested_by" IS NULL OR "decided_by" IS NULL OR "requested_by" <> "decided_by");

ALTER TABLE "mfa_recovery_code" ADD CONSTRAINT "mfa_recovery_code_hash_chk"
  CHECK ("code_hash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "app_user" ADD CONSTRAINT "app_user_mfa_chk"
  CHECK ("mfa_enabled_at" IS NULL OR "mfa_secret_cipher" IS NOT NULL);

-- Audit kaydı değiştirilemez: UPDATE ve TRUNCATE her zaman, DELETE yalnız saklama süresi bakımında
-- (aynı transaction'da `SET LOCAL firsatmeydani.audit_retention = 'on'`) yapılabilir.
CREATE FUNCTION audit_event_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('firsatmeydani.audit_retention', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_event değiştirilemez (%)', TG_OP USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER audit_event_no_update_delete
  BEFORE UPDATE OR DELETE ON "audit_event"
  FOR EACH ROW EXECUTE FUNCTION audit_event_immutable();

CREATE TRIGGER audit_event_no_truncate
  BEFORE TRUNCATE ON "audit_event"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_event_immutable();
