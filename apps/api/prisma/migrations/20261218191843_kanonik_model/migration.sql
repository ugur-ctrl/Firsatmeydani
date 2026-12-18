-- CreateEnum
CREATE TYPE "ProviderType" AS ENUM ('FLIGHT', 'HOTEL');

-- CreateEnum
CREATE TYPE "ProviderStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "Cabin" AS ENUM ('ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS');

-- CreateEnum
CREATE TYPE "Refundability" AS ENUM ('REFUNDABLE', 'PARTIALLY_REFUNDABLE', 'NON_REFUNDABLE');

-- CreateEnum
CREATE TYPE "Board" AS ENUM ('ROOM_ONLY', 'BED_AND_BREAKFAST', 'HALF_BOARD', 'FULL_BOARD', 'ALL_INCLUSIVE');

-- CreateEnum
CREATE TYPE "ProductType" AS ENUM ('FLIGHT', 'HOTEL');

-- CreateTable
CREATE TABLE "provider" (
    "id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "type" "ProviderType" NOT NULL,
    "status" "ProviderStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_mock" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "provider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flight_offer" (
    "id" VARCHAR(40) NOT NULL,
    "provider_id" VARCHAR(64) NOT NULL,
    "provider_offer_ref" TEXT NOT NULL,
    "canonical_key" VARCHAR(64) NOT NULL,
    "comparable_key" VARCHAR(64) NOT NULL,
    "origin" CHAR(3) NOT NULL,
    "destination" CHAR(3) NOT NULL,
    "departure_at" TIMESTAMPTZ(3) NOT NULL,
    "arrival_at" TIMESTAMPTZ(3) NOT NULL,
    "segments" JSONB NOT NULL,
    "cabin" "Cabin" NOT NULL,
    "fare_family" VARCHAR(64) NOT NULL,
    "baggage" JSONB NOT NULL,
    "refundability" "Refundability" NOT NULL,
    "refund_rules" JSONB NOT NULL,
    "passengers" JSONB NOT NULL,
    "base_minor" INTEGER NOT NULL,
    "taxes_minor" INTEGER NOT NULL,
    "fees_minor" INTEGER NOT NULL,
    "total_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "display_total_minor" INTEGER NOT NULL,
    "display_currency" CHAR(3) NOT NULL DEFAULT 'TRY',
    "fx_rate" DECIMAL(18,6),
    "adult_unit_minor" INTEGER NOT NULL,
    "seats_left" INTEGER,
    "source" VARCHAR(64) NOT NULL,
    "last_verified_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "flight_offer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotel" (
    "id" VARCHAR(40) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "region_code" VARCHAR(8) NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "stars" INTEGER NOT NULL,
    "amenities" TEXT[],
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Europe/Istanbul',
    "is_mock" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "hotel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_offer" (
    "id" VARCHAR(40) NOT NULL,
    "hotel_id" VARCHAR(40) NOT NULL,
    "provider_id" VARCHAR(64) NOT NULL,
    "provider_offer_ref" TEXT NOT NULL,
    "canonical_key" VARCHAR(64) NOT NULL,
    "comparable_key" VARCHAR(64) NOT NULL,
    "room_type" VARCHAR(64) NOT NULL,
    "room_name" VARCHAR(160) NOT NULL,
    "board" "Board" NOT NULL,
    "occupancy" JSONB NOT NULL,
    "check_in" DATE NOT NULL,
    "check_out" DATE NOT NULL,
    "nights" INTEGER NOT NULL,
    "refundability" "Refundability" NOT NULL,
    "cancellation_policy" JSONB NOT NULL,
    "base_minor" INTEGER NOT NULL,
    "taxes_minor" INTEGER NOT NULL,
    "fees_minor" INTEGER NOT NULL,
    "total_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "display_total_minor" INTEGER NOT NULL,
    "display_currency" CHAR(3) NOT NULL DEFAULT 'TRY',
    "fx_rate" DECIMAL(18,6),
    "nightly_minor" INTEGER NOT NULL,
    "rooms_left" INTEGER,
    "source" VARCHAR(64) NOT NULL,
    "last_verified_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "room_offer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_observation" (
    "id" BIGSERIAL NOT NULL,
    "product_type" "ProductType" NOT NULL,
    "canonical_key" VARCHAR(64) NOT NULL,
    "comparable_key" VARCHAR(64) NOT NULL,
    "provider_id" VARCHAR(64) NOT NULL,
    "price_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "observed_at" TIMESTAMPTZ(3) NOT NULL,
    "observed_day" DATE NOT NULL,
    "available" BOOLEAN NOT NULL,
    "offer_id" VARCHAR(40),

    CONSTRAINT "price_observation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal" (
    "id" VARCHAR(40) NOT NULL,
    "product_type" "ProductType" NOT NULL,
    "offer_id" VARCHAR(40) NOT NULL,
    "comparable_key" VARCHAR(64) NOT NULL,
    "current_price_minor" INTEGER NOT NULL,
    "reference_price_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "discount_bps" INTEGER NOT NULL,
    "score" DECIMAL(5,2) NOT NULL,
    "evidence" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "verified_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "flight_offer_canonical_key_idx" ON "flight_offer"("canonical_key");

-- CreateIndex
CREATE INDEX "flight_offer_origin_destination_departure_at_idx" ON "flight_offer"("origin", "destination", "departure_at");

-- CreateIndex
CREATE INDEX "flight_offer_expires_at_idx" ON "flight_offer"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "flight_offer_provider_id_provider_offer_ref_key" ON "flight_offer"("provider_id", "provider_offer_ref");

-- CreateIndex
CREATE INDEX "hotel_region_code_idx" ON "hotel"("region_code");

-- CreateIndex
CREATE INDEX "room_offer_canonical_key_idx" ON "room_offer"("canonical_key");

-- CreateIndex
CREATE INDEX "room_offer_hotel_id_check_in_idx" ON "room_offer"("hotel_id", "check_in");

-- CreateIndex
CREATE INDEX "room_offer_expires_at_idx" ON "room_offer"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "room_offer_provider_id_provider_offer_ref_key" ON "room_offer"("provider_id", "provider_offer_ref");

-- CreateIndex
CREATE INDEX "price_observation_comparable_key_currency_observed_at_idx" ON "price_observation"("comparable_key", "currency", "observed_at");

-- CreateIndex
CREATE UNIQUE INDEX "deal_offer_id_key" ON "deal"("offer_id");

-- CreateIndex
CREATE INDEX "deal_expires_at_idx" ON "deal"("expires_at");

-- AddForeignKey
ALTER TABLE "flight_offer" ADD CONSTRAINT "flight_offer_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_offer" ADD CONSTRAINT "room_offer_hotel_id_fkey" FOREIGN KEY ("hotel_id") REFERENCES "hotel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_offer" ADD CONSTRAINT "room_offer_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
