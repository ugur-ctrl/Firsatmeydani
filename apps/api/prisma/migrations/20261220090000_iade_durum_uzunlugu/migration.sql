-- Aşama 5b bulgusu: personel iadesinin ilk durumu 'AWAITING_APPROVAL' (17 karakter) VARCHAR(16)'ya sığmıyordu;
-- POST /v1/admin/bookings/{id}/refunds PostgreSQL'de 500 dönüyordu (bellek içi depolu testler yakalamadı).
ALTER TABLE "refund" ALTER COLUMN "status" TYPE VARCHAR(24);
