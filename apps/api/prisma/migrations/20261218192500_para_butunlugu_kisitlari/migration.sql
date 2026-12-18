-- Para bütünlüğü: toplam = taban + vergi + zorunlu ücret, negatif tutar yok.
ALTER TABLE "flight_offer" ADD CONSTRAINT "flight_offer_money_chk"
  CHECK ("base_minor" >= 0 AND "taxes_minor" >= 0 AND "fees_minor" >= 0
         AND "total_minor" = "base_minor" + "taxes_minor" + "fees_minor"
         AND "display_total_minor" >= 0 AND "adult_unit_minor" >= 0);
ALTER TABLE "room_offer" ADD CONSTRAINT "room_offer_money_chk"
  CHECK ("base_minor" >= 0 AND "taxes_minor" >= 0 AND "fees_minor" >= 0
         AND "total_minor" = "base_minor" + "taxes_minor" + "fees_minor"
         AND "display_total_minor" >= 0 AND "nightly_minor" >= 0 AND "nights" > 0
         AND "check_out" > "check_in");
ALTER TABLE "price_observation" ADD CONSTRAINT "price_observation_price_chk" CHECK ("price_minor" > 0);
ALTER TABLE "deal" ADD CONSTRAINT "deal_values_chk"
  CHECK ("reference_price_minor" > "current_price_minor" AND "current_price_minor" > 0
         AND "discount_bps" BETWEEN 0 AND 10000 AND "score" BETWEEN 0 AND 100);
ALTER TABLE "hotel" ADD CONSTRAINT "hotel_stars_chk" CHECK ("stars" BETWEEN 1 AND 5);
