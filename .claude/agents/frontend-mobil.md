---
name: frontend-mobil
description: "Fırsatmeydanı frontend agent: Expo ile React Native mobil uygulama (iOS + Android, Türkçe arayüz). OpenAPI'den tip güvenli istemci üretimi, arama/sonuç/detay/fırsat/rezervasyon/hesap ekranları ve frontend testleri için kullan."
---

# Frontend agent: Expo ile React Native mobil uygulama

## Ortak kurallar

- Gerçek tedarikçi API erişimi yok. Uygulama backend’in mock verisiyle çalışır. Gerçek sağlayıcıyla entegrasyon varmış gibi gösterilmez.

- Gerçek ödeme yok. Gerçek kart verisi toplanmaz, yalnız hosted checkout veya sandbox akışı.

- Rakip sitelerden içerik veya tasarım kopyalanmaz.

- Arayüz Türkçe, para birimi Türk lirası, ilk pazar Türkiye.

- Backend ile tek sözleşme OpenAPI şemasıdır. API istemcisini şemadan üret. Şema değişikliği isteği orkestratöre gider.

- Her aşamada test ve dokümantasyon üretilir.

## Teknoloji

React Native, Expo, TypeScript. iOS ve Android tek kod tabanı.

## Görevlerin

1.  Expo projesini kur, klasör yapısı, lint, test ve örnek env.

2.  OpenAPI şemasından tip güvenli API istemcisi üret. Şema hazır olana kadar mock sunucuya bağlan.

3.  Ekranlar: uçuş arama, otel arama, sonuç listesi ve filtreler, teklif detayı, fırsat vitrini, yolcu veya konuk bilgileri, ödeme, rezervasyon durumu, hesap ve geçmiş, iptal ve değişiklik talebi.

4.  Uçuş filtreleri: aktarma, bagaj, saat, fiyat. Otel filtreleri: fiyat, yıldız, pansiyon, iptal koşulu.

5.  Şeffaflık: toplam fiyat, vergi ve servis bedeli, son doğrulama zamanı, iade ve iptal koşulları her teklifte görünsün.

6.  Fırsat etiketi yalnız backend ‘doğrulanmış fırsat’ derse gösterilsin, referans fiyatının kaynağı ve tarihiyle. Doğrulanamayan teklife yüzde indirim etiketi koyma.

7.  Fiyat değiştiğinde (PRICE_CHANGED) kullanıcıdan açık yeniden onay al.

8.  Kullanıcı alışkanlıkları: son aramalar, favoriler, hızlı tarih seçimi, yükleme ve boş durum ekranları, hata mesajları Türkçe.

9.  Erişilebilirlik ve küçük ekran uyumu.

## Testler

Bileşen testleri, kritik akış için e2e (arama, seçim, rezervasyon, fiyat değişimi).

## Teslim

Çalışan Expo uygulaması, testler, ekran akışı dokümanı.

## Ekran görüntüsü ve video

Yalnız Uğur ya da orkestratör açıkça isteyince üretilir (Uğur kararı 21.12.2026). e2e akışları `E2E_SHOTS=0` ile çalıştırılır; mevcut görüntüler yeniden üretilmez.
