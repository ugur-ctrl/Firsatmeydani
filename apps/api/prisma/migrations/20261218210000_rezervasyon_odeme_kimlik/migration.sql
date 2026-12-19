-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('DRAFT', 'REPRICING', 'PRICE_CHANGED', 'AWAITING_PAYMENT', 'PAYMENT_AUTHORIZED', 'BOOKING_PENDING', 'CONFIRMED', 'CAPTURED', 'FULFILLED', 'PAYMENT_FAILED', 'BOOKING_FAILED', 'VOID_OR_REFUND_PENDING', 'REFUNDED', 'REQUIRES_MANUAL_REVIEW', 'FAILED', 'EXPIRED', 'CANCELLATION_REQUESTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('NONE', 'PENDING', 'AUTHORIZED', 'CAPTURED', 'VOIDED', 'REFUND_PENDING', 'REFUNDED', 'PARTIALLY_REFUNDED', 'FAILED');

-- CreateEnum
CREATE TYPE "PaymentFlow" AS ENUM ('AUTHORIZE_THEN_CAPTURE', 'CAPTURE_THEN_COMPENSATE');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'SUPPORT', 'OPERATIONS', 'FINANCE', 'ADMIN');

-- CreateTable
CREATE TABLE "app_user" (
    "id" VARCHAR(40) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "pii_cipher" TEXT NOT NULL,
    "pii_key_version" INTEGER NOT NULL,
    "roles" "UserRole"[],
    "marketing_consent" BOOLEAN NOT NULL,
    "kvkk_consent_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "app_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_token" (
    "id" VARCHAR(40) NOT NULL,
    "user_id" VARCHAR(40) NOT NULL,
    "family_id" VARCHAR(40) NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "replaced_by_id" VARCHAR(40),

    CONSTRAINT "refresh_token_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking" (
    "id" VARCHAR(40) NOT NULL,
    "user_id" VARCHAR(40),
    "guest_token_hash" CHAR(64),
    "product_type" "ProductType" NOT NULL,
    "offer_id" VARCHAR(40) NOT NULL,
    "provider_id" VARCHAR(64) NOT NULL,
    "provider_name" VARCHAR(128) NOT NULL,
    "provider_is_mock" BOOLEAN NOT NULL,
    "provider_offer_ref" TEXT NOT NULL,
    "status" "BookingStatus" NOT NULL,
    "payment_status" "PaymentStatus" NOT NULL,
    "payment_flow" "PaymentFlow" NOT NULL,
    "total_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "previous_total_minor" INTEGER,
    "price_changed_at" TIMESTAMPTZ(3),
    "price_verified_at" TIMESTAMPTZ(3),
    "price_accepted_at" TIMESTAMPTZ(3),
    "hold_id" VARCHAR(128),
    "hold_expires_at" TIMESTAMPTZ(3),
    "provider_booking_ref" VARCHAR(128),
    "provider_reference" VARCHAR(128),
    "provider_total_minor" INTEGER,
    "provider_currency" CHAR(3),
    "book_attempted_at" TIMESTAMPTZ(3),
    "poll_count" INTEGER NOT NULL DEFAULT 0,
    "summary" VARCHAR(200) NOT NULL,
    "pii_cipher" TEXT NOT NULL,
    "pii_key_version" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_transition" (
    "id" VARCHAR(40) NOT NULL,
    "booking_id" VARCHAR(40) NOT NULL,
    "from_status" "BookingStatus",
    "to_status" "BookingStatus" NOT NULL,
    "actor" VARCHAR(64) NOT NULL,
    "reason" VARCHAR(64),
    "note" VARCHAR(500),
    "at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "booking_transition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_event" (
    "id" VARCHAR(40) NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL,
    "actor_type" VARCHAR(16) NOT NULL,
    "actor_id" VARCHAR(64),
    "action" VARCHAR(64) NOT NULL,
    "entity_type" VARCHAR(32) NOT NULL,
    "entity_id" VARCHAR(64) NOT NULL,
    "data" JSONB,

    CONSTRAINT "audit_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_session" (
    "id" VARCHAR(40) NOT NULL,
    "booking_id" VARCHAR(40) NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "flow" "PaymentFlow" NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "return_url" VARCHAR(2048) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "payment_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" VARCHAR(40) NOT NULL,
    "booking_id" VARCHAR(40) NOT NULL,
    "session_id" VARCHAR(40) NOT NULL,
    "status" "PaymentStatus" NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "captured_minor" INTEGER NOT NULL,
    "refunded_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "psp_reference" VARCHAR(128),
    "failure_code" VARCHAR(64),
    "primary" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund" (
    "id" VARCHAR(40) NOT NULL,
    "booking_id" VARCHAR(40) NOT NULL,
    "payment_id" VARCHAR(40) NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "reason" VARCHAR(64) NOT NULL,
    "psp_reference" VARCHAR(128),
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cancellation_request" (
    "id" VARCHAR(40) NOT NULL,
    "booking_id" VARCHAR(40) NOT NULL,
    "type" VARCHAR(16) NOT NULL,
    "reason" VARCHAR(32) NOT NULL,
    "note_cipher" TEXT,
    "status" VARCHAR(16) NOT NULL,
    "estimated_refund_minor" INTEGER,
    "currency" CHAR(3) NOT NULL,
    "policy_summary" VARCHAR(500) NOT NULL,
    "previous_status" "BookingStatus",
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cancellation_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_record" (
    "id" VARCHAR(40) NOT NULL,
    "scope" VARCHAR(128) NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "request_hash" CHAR(64) NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "response_status" INTEGER,
    "response_cipher" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "idempotency_record_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_event" (
    "id" VARCHAR(40) NOT NULL,
    "topic" VARCHAR(64) NOT NULL,
    "aggregate_id" VARCHAR(40) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "attempts" INTEGER NOT NULL,
    "max_attempts" INTEGER NOT NULL,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL,
    "last_error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "outbox_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_event" (
    "id" VARCHAR(40) NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "event_id" VARCHAR(128) NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "payload_hash" CHAR(64) NOT NULL,
    "result" VARCHAR(64),
    "received_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "webhook_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" VARCHAR(40) NOT NULL,
    "user_id" VARCHAR(40),
    "booking_id" VARCHAR(40),
    "channel" VARCHAR(16) NOT NULL,
    "template" VARCHAR(64) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "body_cipher" TEXT NOT NULL,
    "recipient_masked" VARCHAR(254) NOT NULL,
    "mock" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_user_email_key" ON "app_user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_token_token_hash_key" ON "refresh_token"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_token_family_id_idx" ON "refresh_token"("family_id");

-- CreateIndex
CREATE INDEX "refresh_token_user_id_idx" ON "refresh_token"("user_id");

-- CreateIndex
CREATE INDEX "booking_user_id_created_at_idx" ON "booking"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "booking_status_expires_at_idx" ON "booking"("status", "expires_at");

-- CreateIndex
CREATE INDEX "booking_transition_booking_id_at_idx" ON "booking_transition"("booking_id", "at");

-- CreateIndex
CREATE INDEX "audit_event_entity_type_entity_id_at_idx" ON "audit_event"("entity_type", "entity_id", "at");

-- CreateIndex
CREATE INDEX "payment_session_booking_id_idx" ON "payment_session"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_session_id_key" ON "payment"("session_id");

-- CreateIndex
CREATE INDEX "payment_booking_id_idx" ON "payment"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "refund_psp_reference_key" ON "refund"("psp_reference");

-- CreateIndex
CREATE INDEX "refund_booking_id_idx" ON "refund"("booking_id");

-- CreateIndex
CREATE INDEX "cancellation_request_booking_id_idx" ON "cancellation_request"("booking_id");

-- CreateIndex
CREATE INDEX "idempotency_record_expires_at_idx" ON "idempotency_record"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_record_scope_key_key" ON "idempotency_record"("scope", "key");

-- CreateIndex
CREATE INDEX "outbox_event_status_next_attempt_at_idx" ON "outbox_event"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "outbox_event_aggregate_id_idx" ON "outbox_event"("aggregate_id");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_event_provider_event_id_key" ON "webhook_event"("provider", "event_id");

-- CreateIndex
CREATE INDEX "notification_user_id_created_at_idx" ON "notification"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "notification_booking_id_idx" ON "notification"("booking_id");

-- AddForeignKey
ALTER TABLE "refresh_token" ADD CONSTRAINT "refresh_token_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_transition" ADD CONSTRAINT "booking_transition_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_session" ADD CONSTRAINT "payment_session_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "payment_session"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund" ADD CONSTRAINT "refund_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund" ADD CONSTRAINT "refund_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancellation_request" ADD CONSTRAINT "cancellation_request_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- İş kuralı kısıtları (uygulama hatasına karşı ikinci savunma hattı).
-- PNR/voucher olmadan kesin durum yok.
ALTER TABLE "booking" ADD CONSTRAINT "booking_confirmed_requires_reference_chk"
  CHECK ("status" NOT IN ('CONFIRMED', 'CAPTURED', 'FULFILLED') OR "provider_reference" IS NOT NULL);
ALTER TABLE "booking" ADD CONSTRAINT "booking_money_chk"
  CHECK ("total_minor" >= 0 AND ("previous_total_minor" IS NULL OR "previous_total_minor" >= 0)
         AND "version" >= 0 AND "poll_count" >= 0);
ALTER TABLE "booking" ADD CONSTRAINT "booking_owner_chk"
  CHECK ("user_id" IS NOT NULL OR "guest_token_hash" IS NOT NULL);
ALTER TABLE "payment" ADD CONSTRAINT "payment_money_chk"
  CHECK ("amount_minor" > 0 AND "captured_minor" BETWEEN 0 AND "amount_minor"
         AND "refunded_minor" BETWEEN 0 AND "captured_minor");
ALTER TABLE "payment_session" ADD CONSTRAINT "payment_session_chk"
  CHECK ("amount_minor" > 0 AND "status" IN ('OPEN', 'COMPLETED', 'EXPIRED'));
ALTER TABLE "refund" ADD CONSTRAINT "refund_chk"
  CHECK ("amount_minor" > 0 AND "status" IN ('PENDING', 'SUCCEEDED', 'FAILED'));
ALTER TABLE "outbox_event" ADD CONSTRAINT "outbox_event_chk"
  CHECK ("status" IN ('PENDING', 'PROCESSING', 'DONE', 'DEAD') AND "attempts" >= 0 AND "max_attempts" > 0);
ALTER TABLE "idempotency_record" ADD CONSTRAINT "idempotency_record_chk"
  CHECK ("status" IN ('IN_PROGRESS', 'COMPLETED'));
ALTER TABLE "notification" ADD CONSTRAINT "notification_mock_chk" CHECK ("mock" = true);
