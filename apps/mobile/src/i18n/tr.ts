/**
 * Türkçe metin kataloğu — uygulamadaki TÜM kullanıcıya görünen metinler burada.
 *
 * Sahibi (içerik): tasarim-ux agent'ı. Bileşenlere metin gömülmez; yeni metin önce buraya eklenir.
 * Parametreli metinler fonksiyondur (tutar/tarih biçimleme çağıran tarafta yapılır, bkz. src/lib/format.ts).
 *
 * Hukuki kısıt (değiştirmeden önce docs/arastirma/05_mevzuat.md): fırsat metinlerinde YÜZDE İNDİRİM
 * ifadesi kullanılmaz; fark yalnız TL ve referans fiyatın kaynağı/tarihiyle anlatılır.
 *
 * Not: Mock rezervasyon katmanının (src/api/mock) ürettiği problem/zaman çizelgesi metinleri sunucuyu taklit
 * eder ve bu katalogda değildir — canlı modda o metinler API'den gelir.
 */
import type { Board, BookingStatus, PaxType, PaymentStatus } from '@firsatmeydani/api-client';

export const tr = {
  brand: {
    name: 'Fırsatmeydanı',
    tagline: 'Fırsatlar tek meydanda. Yola şeffaf çıkın.',
    /** Kelime markası küçük harfle yazılır (logo v2 · Kesişim). */
    wordmark: 'fırsatmeydanı',
  },

  common: {
    retry: 'Tekrar dene',
    clear: 'Temizle',
    cancel: 'Vazgeç',
    back: 'Geri',
    goHome: 'Ana sayfaya dön',
    backToSearch: 'Aramaya dön',
    changeSearch: 'Aramayı değiştir',
    doSearch: 'Arama yap',
    flight: 'Uçuş',
    hotel: 'Otel',
    all: 'Tümü',
    loadingSuffix: '…',
    mockProvider: 'Test verisi, gerçek satış yok',
    mockHotel: 'Kurgusal tesis (test verisi)',
    providerLabel: (name: string) => `Sağlayıcı: ${name}`,
    providerWithMock: (name: string, mock: boolean) => `Sağlayıcı: ${name}${mock ? ' (test)' : ''}`,
    priceVerified: (ago: string) => `Fiyat ${ago}`,
    totalInclusive: 'Toplam fiyat · vergi ve servis bedeli dahil',
    totalShort: 'Toplam · vergi ve servis bedeli dahil',
    favAdd: (what: string) => `${what} favorilere ekle`,
    favRemove: (what: string) => `${what} favorilerden çıkar`,
    stars: (n: number) => `${n} yıldızlı`,
    starChip: (n: number) => `${n} yıldız`,
    adults: (n: number) => `${n} yetişkin`,
    children: (n: number) => `${n} çocuk`,
    infants: (n: number) => `${n} bebek`,
    passengers: (n: number) => `${n} yolcu`,
    people: (n: number) => `${n} kişi`,
    nights: (n: number) => `${n} gece`,
    oneWay: 'tek yön',
    decrease: (label: string) => `${label} azalt`,
    increase: (label: string) => `${label} artır`,
    valueOf: (label: string, value: number) => `${label}: ${value}`,
  },

  time: {
    justVerified: 'az önce doğrulandı',
    minutesAgo: (n: number) => `${n} dk önce doğrulandı`,
    hoursAgo: (n: number) => `${n} sa önce doğrulandı`,
    verifiedOn: (when: string) => `${when} tarihinde doğrulandı`,
    unknown: 'doğrulama zamanı bilinmiyor',
    minutes: (m: number) => `${m} dk`,
    hours: (h: number) => `${h} sa`,
    hoursMinutes: (h: number, m: number) => `${h} sa ${m} dk`,
    months: [
      'Ocak',
      'Şubat',
      'Mart',
      'Nisan',
      'Mayıs',
      'Haziran',
      'Temmuz',
      'Ağustos',
      'Eylül',
      'Ekim',
      'Kasım',
      'Aralık',
    ],
    weekdaysShort: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'],
    quick: {
      bugun: 'Bugün',
      yarin: 'Yarın',
      haftasonu: 'Bu hafta sonu',
      '7gun': '+7 gün',
      '14gun': '+14 gün',
      '30gun': '+30 gün',
    } as Record<string, string>,
    prevMonth: 'Önceki ay',
    nextMonth: 'Sonraki ay',
  },

  tabs: {
    search: 'Ara',
    searchHeader: 'Fırsatmeydanı',
    deals: 'Fırsatlar',
    dealsHeader: 'Doğrulanmış fırsatlar',
    favorites: 'Favoriler',
    account: 'Hesap',
  },

  screens: {
    flightResults: 'Uçuş sonuçları',
    hotelResults: 'Otel sonuçları',
    offer: 'Teklif detayı',
    travellers: 'Yolcu ve iletişim bilgileri',
    bookingStatus: 'Rezervasyon durumu',
    priceChange: 'Fiyat değişikliği',
    payment: 'Ödeme',
    cancellation: 'İptal veya değişiklik',
    sandbox: 'Deneme ödemesi (sandbox)',
    login: 'Giriş yap',
    register: 'Hesap oluştur',
    notifications: 'Bildirimler',
    developer: 'Mock senaryoları',
    licenses: 'Lisanslar',
  },

  mode: {
    noticeShort: 'Test sürümü: gerçek satış ve ödeme yok.',
    details: 'Ayrıntı',
    detailsHide: 'Ayrıntıyı gizle',
    notice:
      'Test sürümü: Uçuş ve otel sonuçları kurgusal test verisidir, gerçek bilet veya oda satılmaz. Ödeme yalnız deneme (sandbox) ortamında yapılır; gerçek para çekilmez.',
    catalogMock: ' Arama sonuçları ve fiyatlar bu cihazda üretilir.',
    catalogNotice:
      'Test verisi, gerçek satış yok: uçuşlar, oteller ve fiyatlar bu cihazda üretilen kurgusal örneklerdir.',
    bookingMock: ' Rezervasyon adımları da bu cihazda taklit edilir.',
  },

  network: {
    offline: 'Çevrimdışısınız. Arama ve rezervasyon için internet bağlantısı gerekiyor.',
  },

  states: {
    loadingResults: 'Sonuçlar yükleniyor',
    unexpected: 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.',
  },

  search: {
    errMaxNights: 'Otelde en fazla 30 gece arayabilirsiniz.',
    recentTitle: 'Son aramalar',
    recentHotel: (city: string) => `${city} oteli`,
  },

  /** Sohbetle arama: sorular, yanıt önerileri ve sınır açıklamaları (rehber: "siz" hitabı). */
  assistant: {
    ask: {
      destination: 'Nereye gitmek istiyorsunuz?',
      kind: 'Uçuş mu, otel mi, ikisi birden mi arayalım?',
      origin: 'Nereden yola çıkacaksınız?',
      dateFlight: 'Hangi gün gitmek istiyorsunuz?',
      dateHotel: 'Hangi gün giriş yapacaksınız?',
      nightsFlight: 'Kaç gün kalacaksınız? Dönüş yoksa “Tek yön” yazın.',
      nightsHotel: 'Kaç gece kalacaksınız?',
      people: 'Toplam kaç kişisiniz?',
      children:
        'Aranızda çocuk var mı? Varsa yolculuk tarihindeki yaşlarını yazın (örneğin 4 ve 7).',
      ages: 'Çocukların yolculuk tarihindeki yaşlarını yazın (örneğin 4 ve 7).',
      agesOf: (n: number) =>
        `${n} çocuğun da yolculuk tarihindeki yaşını yazın${n > 1 ? ' (örneğin 4 ve 7)' : ''}.`,
      cabin: 'Hangi kabini istersiniz: ekonomi, premium ekonomi, business?',
    },
    options: {
      places: ['Antalya', 'İzmir', 'Bodrum', 'Trabzon', 'İstanbul', 'Paris'],
      origins: ['İstanbul', 'Ankara', 'İzmir', 'Antalya'],
      kind: ['Uçuş', 'Otel', 'Uçuş ve otel'],
      date: ['Yarın', 'Bu hafta sonu', '1 hafta sonra'],
      oneWay: 'Tek yön',
      nights: ['2 gece', '3 gece', '5 gece', '7 gece'],
      people: ['Tek başıma', '2 kişi', '3 kişi', '4 kişi'],
      children: ['Çocuk yok', 'Çocuk var'],
      cabin: ['Ekonomi', 'Premium ekonomi', 'Business'],
    },
    kind: { flight: 'Uçuş', hotel: 'Otel', both: 'Uçuş ve otel' },
    slot: {
      destination: 'Varış yeri',
      kind: 'Uçuş / otel',
      origin: 'Kalkış yeri',
      date: 'Tarih',
      nights: 'Kalış süresi',
      people: 'Kişiler',
      children: 'Çocuklar',
      ages: 'Yaşlar',
      cabin: 'Kabin',
    },
    confirm: (summary: string) => `Şöyle anladım:\n${summary}\nDoğruysa aramayı başlatın.`,
    editHint: 'Düzeltmek için bilgiye dokunun veya yazın',
    editA11y: (what: string) => `${what} bilgisini değiştir`,
    search: 'Ara',
    readyOne: 'Arama hazır. Sonuçlara aşağıdan dönebilirsiniz.',
    readyMany:
      'Aramalar hazır. Her birini aşağıdan ayrı açın; uçuşlar ve otel ayrı ayrı rezerve edilir, her birinin fiyatı ve iptal koşulu kendine aittir.',
    outbound: (route: string) => `Gidiş: ${route}`,
    inbound: (route: string) => `Dönüş: ${route}`,
    flights: (route: string) => `Uçuşlar: ${route}`,
    hotels: (city: string) => `Oteller: ${city}`,
    restart: 'Yeni arama',
    notUnderstood: 'Bunu anlayamadım.',
    notUnderstoodEdit:
      'Bunu anlayamadım. Neyi değiştirmek istediğinizi yazın, örneğin “3 kişi” veya “20 Ocak”.',
    unknownPlace:
      'Bu yeri listemizde bulamadım. Şu an arama yapılabilen yerler: İstanbul, Ankara, İzmir, Antalya, Dalaman, Bodrum, Trabzon, Berlin, Amsterdam, Paris, Dubai.',
    noHotelRegion: (city: string) => `${city} için henüz otel araması yok.`,
    flightOnly: 'Yalnız uçuş arıyoruz.',
    sameCity: 'Kalkış ve varış yeri aynı olamaz.',
    pastDate: 'Bu tarih geçmişte kaldı.',
    farDate: (day: string) => `En geç ${day} tarihine kadar arama yapılabiliyor.`,
    returnBeforeStart: 'Dönüş, gidişten önce olamaz.',
    hotelNeedsNight: 'Otel araması için en az 1 gece gerekiyor.',
    ageLimit: 'Çocuk yaşı 0–17 arasında olmalı; 18 yaş ve üzeri yetişkin sayılır.',
    needAdult: 'En az 1 yetişkin gerekiyor.',
    flightLimit: 'Bir aramada en fazla 9 koltuk seçilebiliyor.',
    hotelLimit: 'Otelde bir oda için en fazla 4 yetişkin ve 4 çocuk aranabiliyor.',
    infantLimit: 'Bebek sayısı yetişkin sayısını aşamaz.',
    inputLabel: 'Mesajınız',
    placeholder: 'Örneğin: 15 Ocak’ta 2 kişi İzmir’e',
    send: 'Gönder',
    calendarOpen: 'Takvimden seç',
    calendarClose: 'Takvimi kapat',
    you: (text: string) => `Siz: ${text}`,
    bot: (text: string) => `Fırsatmeydanı: ${text}`,
    privacy: 'Yazdıklarınız bu cihazda işlenir ve sohbet saklanmaz.',
  },

  /** Sunucusuz test sürümünün kurgusal kural metinleri */
  demoCatalog: {
    flightRules: (f: {
      fareFamily: string;
      refundPenaltyPercent: number | null;
      changeable: boolean;
      changePenaltyPercent: number | null;
    }) => [
      `Tarife: ${f.fareFamily} (kurgusal test kuralı).`,
      f.refundPenaltyPercent === null
        ? 'İade edilemez; yalnız vergiler iade edilir.'
        : `İade: taban ücretten %${f.refundPenaltyPercent} kesinti.`,
      f.changeable
        ? `Değişiklik: taban ücretten %${f.changePenaltyPercent ?? 0} kesinti ve fiyat farkı.`
        : 'Değişiklik yapılamaz.',
    ],
    hotelRules: (flexible: boolean) => [
      flexible
        ? 'Girişten 3 gün öncesine kadar ücretsiz iptal (kurgusal test kuralı).'
        : 'İade edilemez fiyat: iptal veya değişiklikte ücret iadesi yapılmaz (kurgusal test kuralı).',
      'Giriş 14:00, çıkış 12:00 (yerel saat).',
    ],
  },

  /** Sesle giriş ve açık onay. Onay metni taslaktır; hukuk onayı bekler. */
  voice: {
    speak: 'Konuşun',
    stop: 'Bitir',
    starting: 'Açılıyor',
    listening: 'Dinliyoruz. Bitince durabilir veya “Bitir”e dokunabilirsiniz.',
    consentTitle: 'Sesle arama için onayınız gerekiyor',
    consentPoints: [
      'Konuşmanız, yazıya çevrilmesi için cihazınızın veya tarayıcınızın ses tanıma hizmetine (örneğin Apple veya Google) gönderilebilir.',
      'Bu hizmetlerin sunucuları yurt dışında olabilir; sesinizi kendi koşullarına göre işlerler.',
      'Fırsatmeydanı ses kaydı almaz ve saklamaz; yalnız yazıya çevrilen metni aramanız için kullanır.',
      'Mikrofon yalnız siz düğmeye dokununca açılır. Onayınızı Hesap ekranından istediğiniz zaman geri çekebilirsiniz.',
      'Onay vermezseniz aynı aramayı yazarak yapabilirsiniz.',
    ],
    consentDraft: 'Bu metnin son hali hukuki inceleme sonrası yayımlanacaktır.',
    accept: 'Onaylıyorum, mikrofonu aç',
    decline: 'Onaylamıyorum, yazacağım',
    openSettings: 'Ayarları aç',
    problem: {
      denied:
        'Mikrofon izni kapalı. Cihaz veya tarayıcı ayarlarından açabilir ya da yazabilirsiniz.',
      silent: 'Sizi duyamadık. Yeniden deneyebilir veya yazabilirsiniz.',
      failed: 'Ses tanıma şu an çalışmıyor. Yeniden deneyebilir veya yazabilirsiniz.',
    },
    accountTitle: 'Sesle arama onayı',
    accountGiven: (when: string) =>
      `${when} tarihinde onay verdiniz. Konuşmanız cihazınızın ses tanıma hizmetine gönderilebilir.`,
    withdraw: 'Onayı geri çek',
  },

  /** Kaydırmalı sonuç kartları */
  deck: {
    viewLabel: 'Görünüm',
    cards: 'Kartlar',
    list: 'Liste',
    hint: 'Sağa kaydırın: favorilere ekle · Sola kaydırın: geç · Dokunun: ayrıntı',
    progress: (i: number, total: number) => `${i} / ${total}`,
    like: 'Beğen',
    pass: 'Geç',
    undo: 'Geri al',
    moreRooms: (n: number) => `Bu otelde ${n} oda seçeneği daha var; hepsi “Liste” görünümünde.`,
    doneTitle: (n: number) => `Beğendikleriniz: ${n}`,
    doneHint: 'Favorilerinize de eklendi. Karşılaştırıp birini açabilirsiniz.',
    noneTitle: 'Hiçbir seçeneği beğenmediniz',
    noneHint: 'Kartlara baştan bakabilir veya aramayı değiştirebilirsiniz.',
    again: 'Baştan bak',
  },

  results: {
    loadingFlights: 'Uçuşlar aranıyor',
    loadingHotels: 'Oteller aranıyor',
    noFlights: 'Bu tarihte uçuş bulunamadı',
    noFlightsHint: 'Farklı bir tarih veya havalimanı deneyebilirsiniz.',
    noHotels: 'Bu tarihlerde müsait oda bulunamadı',
    noHotelsHint: 'Farklı tarih veya konaklayan sayısı deneyebilirsiniz.',
    filtersButton: (open: boolean, active: number) =>
      `${open ? 'Filtreleri gizle' : 'Filtreler'}${active ? ` (${active})` : ''}`,
    flightCount: (shown: number, total: number) =>
      `${shown} uçuş gösteriliyor (toplam ${total}) · toplam fiyata göre ucuzdan pahalıya`,
    hotelCount: (shown: number, total: number) =>
      `${shown} tesis gösteriliyor (toplam ${total}) · fiyatlar konaklamanın tamamı içindir`,
    noFilteredFlights: 'Filtrelere uyan uçuş yok',
    noFilteredRooms: 'Filtrelere uyan oda yok',
    noFilteredHint: 'Bazı filtreleri kaldırmayı deneyin.',
    hotelsTitle: (city: string) => `${city} otelleri`,
    childAgesText: (ages: number[]) => `, ${ages.length} çocuk (${ages.join(', ')} yaş)`,
    staleHidden: (minutes: number, count: number) =>
      ` Fiyatı son ${minutes} dakikada doğrulanmamış ${count} teklif listelenmedi.`,
    providersFailed: (list: string) =>
      `Bazı sağlayıcılardan yanıt alınamadı: ${list}. Sonuçlar eksik olabilir.`,
    providerStatus: {
      TIMEOUT: 'zaman aşımı',
      CIRCUIT_OPEN: 'geçici olarak devre dışı',
      RATE_LIMITED: 'istek sınırı aşıldı',
      ERROR: 'yanıt hatası',
    } as Record<string, string>,
  },

  filters: {
    title: (active: number) => `Filtreler${active ? ` (${active})` : ''}`,
    resultCount: (n: number) => `${n} sonuç`,
    hotelCount: (n: number) => `${n} tesis`,
    stops: 'Aktarma',
    direct: 'Aktarmasız',
    maxOneStop: 'En fazla 1 aktarma',
    baggage: 'Bagaj',
    checkedIncluded: 'Kayıtlı bagaj dahil',
    departure: 'Kalkış saati',
    bands: {
      gece: 'Gece (00–06)',
      sabah: 'Sabah (06–12)',
      ogle: 'Öğleden sonra (12–18)',
      aksam: 'Akşam (18–24)',
    },
    price: 'Toplam fiyat',
    priceUnder: (amount: string) => `${amount} altı`,
    stars: 'Yıldız',
    board: 'Pansiyon',
    cancellation: 'İptal koşulu',
    cancellationOptions: {
      FREE: 'Ücretsiz iptal',
      PARTIAL: 'Kısmi iade',
      NON_REFUNDABLE: 'İade edilemez',
    },
    clear: 'Filtreleri temizle',
  },

  boards: {
    ROOM_ONLY: 'Yalnız oda',
    BED_AND_BREAKFAST: 'Oda + kahvaltı',
    HALF_BOARD: 'Yarım pansiyon',
    FULL_BOARD: 'Tam pansiyon',
    ALL_INCLUSIVE: 'Her şey dahil',
  } satisfies Record<Board, string>,

  cabins: {
    ECONOMY: 'Ekonomi',
    PREMIUM_ECONOMY: 'Premium ekonomi',
    BUSINESS: 'Business',
  } as Record<string, string>,

  pax: {
    label: {
      ADT: 'Yetişkin (12+ yaş)',
      CHD: 'Çocuk (2–11 yaş)',
      INF: 'Bebek (0–1 yaş, kucakta)',
    } satisfies Record<PaxType, string>,
    short: { ADT: 'Yetişkin', CHD: 'Çocuk', INF: 'Bebek' } satisfies Record<PaxType, string>,
    ages: { ADT: '12+ yaş', CHD: '2–11 yaş', INF: '0–1 yaş' } satisfies Record<PaxType, string>,
  },

  terms: {
    refundable: (pct: number | null) =>
      pct ? `İade edilebilir (tutarın %${pct} kadarı kesilir)` : 'İade edilebilir (kesintisiz)',
    partial: (pct: number | null) => `Kısmi iade (tutarın %${pct ?? '?'} kadarı kesilir)`,
    nonRefundable: 'İade edilemez',
    notChangeable: 'Değişiklik yapılamaz',
    changeable: (pct: number | null) =>
      pct
        ? `Değişiklik yapılabilir (tutarın %${pct} kadarı kesilir, fark ücreti ayrıca)`
        : 'Değişiklik yapılabilir (kesintisiz, fark ücreti ayrıca)',
    checked: (pieces: number, kg: number) =>
      `Kayıtlı bagaj ${pieces > 1 ? `${pieces} × ` : ''}${kg} kg`,
    noChecked: 'Kayıtlı bagaj yok',
    cabinBag: (pieces: number, kg: number) => `Kabin ${pieces > 1 ? `${pieces} × ` : ''}${kg} kg`,
    hotelNonRefundable: 'İade edilemez (iptalde ücret iadesi yok)',
    freeUntil: (until: string, pct: number) =>
      pct
        ? `${until} (TR saati) tarihine kadar ücretsiz iptal; sonrasında tutarın %${pct} kadarı kesilir`
        : `${until} (TR saati) tarihine kadar ücretsiz iptal`,
    penalty: (pct: number) => `İptalde tutarın %${pct} kadarı kesilir`,
    freeCancel: 'Ücretsiz iptal',
    direct: 'Aktarmasız',
    stops: (n: number) => `${n} aktarma`,
    seatsLeft: (n: number) => `Sağlayıcının bildirdiği müsait koltuk: ${n}`,
  },

  price: {
    a11ySummary: (total: string, base: string, taxes: string, fees: string) =>
      `Toplam ${total}, vergi ve servis bedeli dahil. Taban ücret ${base}, vergiler ${taxes}, servis ve zorunlu ücretler ${fees}.`,
    compactLine: (base: string, taxes: string, fees: string) =>
      `Taban ${base} · Vergi ${taxes} · Servis ve ücretler ${fees}`,
    base: 'Taban ücret',
    taxes: 'Vergiler',
    fees: 'Servis bedeli ve zorunlu ücretler',
    total: 'Toplam',
    perPassenger: (count: number, type: string, ages: string, unit: string, total: string) =>
      `${count} × ${type} (${ages}): ${unit} / kişi = ${total}`,
    fx: (providerTotal: string, from: string, rate: string, asOf: string) =>
      `Sağlayıcı fiyatı ${providerTotal}; TL karşılığı test kur tablosuyla hesaplandı (1 ${from} = ${rate} TL, ${asOf}). Gerçek piyasa kuru değildir.`,
  },

  deal: {
    verified: 'Doğrulanmış fırsat',
    current: 'Güncel teklif',
    belowReference: (amount: string, unit: string) =>
      `Son 30 günün referans fiyatından ${amount} düşük (${unit} için)`,
    unitAdult: '1 yetişkin bileti',
    unitNightly: 'gecelik fiyat',
    howReference: 'Referans nasıl hesaplandı?',
    referenceShort: (price: string, count: number, range: string) =>
      `Referans: ${price} · ${count} gözlem · ${range}`,
    referenceLong: (
      price: string,
      unit: string,
      count: number,
      days: number,
      range: string,
      last: string,
    ) =>
      `Referans fiyat ${price} (${unit}): Fırsatmeydanı'nın kendi fiyat gözlemlerinin 30 günlük ortanca değeri (medyan). ${count} gözlem, ${days} farklı gün, ${range}. Son gözlem: ${last}.`,
    showcaseIntro:
      "Burada yalnız iki koşulu birlikte sağlayan teklifler yer alır: fiyatı son 15 dakikada sağlayıcıda doğrulandı ve son 30 günün referans fiyatının belirgin biçimde altında. Referans fiyat, Fırsatmeydanı'nın kendi fiyat gözlemlerinin ortanca değeridir; kaynağı ve tarih aralığı her fırsatta yazar.",
    loading: 'Fırsatlar yükleniyor',
    empty: 'Şu anda doğrulanmış fırsat yok',
    emptyHint:
      'Fırsat etiketi yalnız yeterli fiyat geçmişi olan ve fiyatı son 15 dakikada doğrulanan tekliflere verilir. Daha sonra tekrar bakabilir veya arama yapabilirsiniz.',
    cardNote:
      'Toplam fiyat · vergi ve servis bedeli dahil. Kırılım, iade ve iptal koşulları teklif detayında.',
    cardA11y: (title: string, total: string) => `${title}. Toplam ${total}. Teklif ayrıntıları`,
  },

  favorites: {
    intro:
      'Favoriler yalnız bu cihazda saklanır. Gösterilen tutar kaydettiğiniz andaki fiyattır; güncel fiyat ve yer durumu teklif açıldığında yeniden doğrulanır.',
    empty: 'Henüz favoriniz yok',
    emptyHint:
      'Sonuç kartını sağa kaydırarak ya da kalp simgesine dokunarak teklifleri buraya ekleyebilirsiniz.',
    savedPrice: (total: string, when: string) =>
      `Kaydedildiğinde: ${total} (vergiler dahil) · ${when}`,
    open: 'Güncel fiyatı gör',
    remove: 'Favorilerden çıkar',
    flightWhat: 'Uçuşu',
    roomWhat: 'En uygun odayı',
    offerWhat: 'Teklifi',
  },

  cards: {
    flightA11y: (title: string, stops: string, total: string) =>
      `${title}, ${stops}, toplam ${total}. Ayrıntılar`,
    hotelA11y: (name: string, stars: number, total: string) =>
      `${name}, ${stars} yıldız, en düşük toplam ${total}. Ayrıntılar`,
    roomA11y: (room: string, board: string, total: string) =>
      `${room}, ${board}, toplam ${total}. Ayrıntılar`,
    roomLine: (board: string, nights: number, nightly: string) =>
      `${board} · ${nights} gece · gecelik ${nightly}`,
    cheapest: (total: string) => `En düşük toplam: ${total} (vergi ve servis bedeli dahil)`,
  },

  offer: {
    loading: 'Teklif yükleniyor',
    flightBadge: 'Uçuş teklifi',
    hotelBadge: 'Otel teklifi',
    stale:
      'Bu fiyat 15 dakikadan uzun süredir doğrulanmadı. Devam etmeden önce "Fiyatı şimdi doğrula" ile güncel fiyatı görün; rezervasyon adımında fiyat sağlayıcıda yeniden doğrulanır.',
    itinerary: (date: string, stops: string, duration: string) =>
      `${date} · ${stops} · toplam ${duration}`,
    nextDay: ' (+1 gün)',
    segmentLine: (carrier: string, flightNo: string, duration: string) =>
      `${carrier} · ${flightNo} · ${duration} · saatler yerel`,
    connection: (city: string, code: string) => `Aktarma: ${city} (${code})`,
    fareTitle: 'Tarife ve koşullar',
    passengersLine: (text: string) => `Yolcular: ${text}`,
    amenities: (list: string) => `Olanaklar: ${list}`,
    stayLine: (nights: number, nightly: string) => `${nights} gece · gecelik ${nightly}`,
    cancellationTitle: 'İptal koşulu',
    priceTitle: 'Fiyat',
    verifyNow: 'Fiyatı şimdi doğrula',
    repriceConfirmed: 'Fiyat sağlayıcıda az önce doğrulandı; değişiklik yok.',
    repriceSoldOut: 'Bu teklif için yer kalmadı. Lütfen başka bir seçenek seçin.',
    repriceChanged: (from: string, to: string) => `Fiyat değişti: ${from} → ${to}`,
    repriceChangedHint:
      'Devam ederseniz rezervasyon adımında yeni tutarı ayrıca onaylamanız istenecek.',
    rulesTitle: 'Kurallar',
    rulesSourceProvider: 'Kaynak: sağlayıcı (test verisi)',
    rulesSourceCanonical: 'Kaynak: teklif bilgilerinden derlendi (sağlayıcı kural metni sunmuyor)',
    alternativesTitle: 'Aynı teklif, diğer sağlayıcılardaki fiyatlar',
    alternative: (name: string, mock: boolean, total: string, ago: string) =>
      `${name}${mock ? ' (test)' : ''}: ${total} · ${ago}`,
    continueFlight: 'Yolcu bilgilerine geç',
    continueHotel: 'Konuk bilgilerine geç',
    hotelFallback: 'Otel',
  },

  bookingForm: {
    selected: (total: string) => `Seçilen teklif: ${total} (vergi ve servis bedeli dahil)`,
    nextStepNote:
      'Bir sonraki adımda fiyat sağlayıcıda yeniden doğrulanır. Fiyat değişirse yeni tutarı siz onaylamadan devam edilmez.',
    guestNote: ' Üye girişi yapmadan misafir olarak devam ediyorsunuz.',
    intlNotice:
      'Dış hat uçuşu: Her yolcu için pasaport bilgisi zorunludur. Adları pasaporttaki gibi yazın.',
    domesticNotice:
      'İç hat uçuşu: Adları kimlikteki gibi yazın. T.C. kimlik numarası isteğe bağlıdır.',
    travellerTitle: (i: number, label: string) => `${i}. yolcu · ${label}`,
    guestTitle: (i: number, label: string) => `${i}. konuk · ${label}`,
    guestAdult: 'Yetişkin',
    guestChild: (age: number | undefined) => `Çocuk (${age} yaş)`,
    firstName: 'Ad',
    lastName: 'Soyad',
    birthDate: 'Doğum tarihi',
    dateHint: 'GG.AA.YYYY',
    gender: 'Cinsiyet (isteğe bağlı)',
    genders: { F: 'Kadın', M: 'Erkek', X: 'Belirtmek istemiyorum' },
    passportNumber: 'Pasaport numarası',
    passportExpiry: 'Pasaport geçerlilik tarihi',
    passportCountry: 'Pasaportu veren ülke',
    passportCountryHint: '2 harfli kod, ör. TR',
    nationalId: 'T.C. kimlik numarası (isteğe bağlı)',
    contactTitle: 'İletişim bilgileri',
    contactNote:
      'Rezervasyon durumu ve belgeler bu adrese gönderilir (test sürümünde e-posta gerçekten gönderilmez).',
    email: 'E-posta',
    phone: 'Cep telefonu',
    phoneHint: 'ör. 0555 123 45 67',
    errorSummary: (n: number) =>
      `${n} bölümde eksik veya hatalı bilgi var. Alanların altındaki açıklamalara göre düzeltin.`,
    errorLinkA11y: (section: string) => `${section} bölümüne git`,
    submit: 'Fiyatı doğrula ve devam et',
    submitHint: 'Güncel fiyat sağlayıcıda doğrulanır; fiyat değiştiyse onayınız istenir',
  },

  validation: {
    required: (label: string) => `${label} zorunlu.`,
    tooLong: (label: string) => `${label} en fazla 60 karakter olabilir.`,
    nameChars: (label: string) => `${label} yalnız harf, boşluk, kesme ve tire içerebilir.`,
    birthRequired: 'Doğum tarihi zorunlu (GG.AA.YYYY).',
    birthInvalid: 'Geçerli bir doğum tarihi girin (GG.AA.YYYY).',
    birthFuture: 'Doğum tarihi gelecekte olamaz.',
    paxMismatch: (age: number, expected: string, slot: string) =>
      `Uçuş tarihinde ${age} yaşında olacak; bu yolcu ${expected} sayılır, ancak bu alan ${slot} için. Yolcu sayılarını aramada düzeltin.`,
    nationalId: 'T.C. kimlik numarası geçersiz.',
    passportRequired: 'Dış hat uçuşlarda pasaport numarası zorunlu.',
    passportFormat: 'Pasaport numarası 5–20 karakter olmalı ve yalnız harf ile rakam içermeli.',
    passportExpiryRequired: 'Pasaport geçerlilik tarihi zorunlu.',
    dateInvalid: 'Geçerli bir tarih girin (GG.AA.YYYY).',
    passportExpired: 'Pasaportun geçerlilik süresi uçuş tarihinden önce bitiyor.',
    countryCode: 'Veren ülke 2 harfli kod olmalı (ör. TR).',
    childAge: 'Çocuk konuğun yaşı 0–17 arasında olmalı.',
    email: 'Geçerli bir e-posta adresi girin.',
    phone: 'Geçerli bir cep telefonu girin (ör. 0555 123 45 67).',
  },

  priceChange: {
    title: 'Fiyat değişti',
    changedAgain:
      'Siz onaylarken fiyat bir kez daha değişti. Lütfen aşağıdaki güncel tutarı kontrol edin.',
    intro:
      'Sağlayıcı (test) fiyatı yeniden doğrularken farklı bir toplam bildirdi. Devam etmek için yeni toplamı onaylamanız gerekir; onayınız olmadan ödeme adımına geçilmez.',
    previous: 'Önceki toplam',
    next: 'Yeni toplam',
    up: (diff: string) => `Fiyat ${diff} arttı.`,
    down: (diff: string) => `Fiyat ${diff} düştü.`,
    same: 'Tutar aynı.',
    inclusive: 'Vergi ve servis bedeli dahildir.',
    accept: (total: string) => `Yeni fiyatı onaylıyorum: ${total}`,
    decline: 'Şimdi onaylama',
    none: 'Bu rezervasyonda onay bekleyen bir fiyat değişikliği yok.',
    goStatus: 'Rezervasyon durumuna git',
    deadline: (when: string) =>
      `Yeni fiyatı onaylamak için son an: ${when}. Bu süreden sonra rezervasyon düşer.`,
  },

  bookingStatus: {
    labels: {
      DRAFT: 'Taslak',
      REPRICING: 'Fiyat doğrulanıyor',
      PRICE_CHANGED: 'Fiyat değişti — onayınız bekleniyor',
      AWAITING_PAYMENT: 'Ödeme bekleniyor',
      PAYMENT_AUTHORIZED: 'Provizyon alındı (tahsil edilmedi)',
      BOOKING_PENDING: 'Sağlayıcı onayı bekleniyor',
      CONFIRMED: 'Sağlayıcı onayladı',
      CAPTURED: 'Tahsilat tamamlandı',
      FULFILLED: 'Bilet/voucher düzenlendi',
      PAYMENT_FAILED: 'Ödeme başarısız',
      BOOKING_FAILED: 'Rezervasyon yapılamadı',
      VOID_OR_REFUND_PENDING: 'İade/iptal işleniyor',
      REFUNDED: 'İade edildi',
      REQUIRES_MANUAL_REVIEW: 'Ekibimiz inceliyor',
      FAILED: 'İşlem başarısız',
      EXPIRED: 'Süresi doldu',
      CANCELLATION_REQUESTED: 'İptal/değişiklik talebi alındı',
      CANCELLED: 'İptal edildi',
    } satisfies Record<BookingStatus, string>,
    payment: {
      NONE: 'Ödeme yapılmadı',
      PENDING: 'Ödeme sayfası açıldı',
      AUTHORIZED: 'Provizyon alındı (tutar bloke, tahsil edilmedi)',
      CAPTURED: 'Tahsil edildi',
      VOIDED: 'Provizyon iptal edildi',
      REFUND_PENDING: 'İade işleniyor',
      REFUNDED: 'İade edildi',
      PARTIALLY_REFUNDED: 'Kısmen iade edildi',
      FAILED: 'Başarısız',
    } satisfies Record<PaymentStatus, string>,
    /** Durum ekranının üst mesajı. "Kesinleşti" YALNIZ isConfirmed === true iken (confirmedTitle). */
    headline: {
      PRICE_CHANGED: 'Fiyat değişti. Devam etmek için yeni fiyatı onaylayın.',
      AWAITING_PAYMENT: 'Ödeme bekleniyor. Rezervasyon henüz kesin değil.',
      PAYMENT_AUTHORIZED:
        'Kartınızdan provizyon alındı, tutar henüz tahsil edilmedi. Sağlayıcı onayı bekleniyor; rezervasyon henüz kesin değil.',
      BOOKING_PENDING:
        'Sağlayıcı onayı bekleniyor. Rezervasyon henüz kesin değil; onaylanınca burada ve e-postayla bildireceğiz.',
      CONFIRMED: 'Sağlayıcı yanıtı işleniyor. Rezervasyon kodu gelene kadar kesin sayılmaz.',
      PAYMENT_FAILED: 'Ödeme tamamlanamadı. Kartınızdan tutar çekilmedi; tekrar deneyebilirsiniz.',
      BOOKING_FAILED:
        'Sağlayıcı rezervasyonu yapamadı. Ödemenizin tamamı iade edilecek; süreci bu ekrandan izleyebilirsiniz.',
      VOID_OR_REFUND_PENDING: 'Ödemeniz iade ediliyor. Tamamlandığında burada göreceksiniz.',
      REFUNDED: 'Rezervasyon yapılamadı; ödemenizin tamamı iade edildi.',
      EXPIRED:
        'Ödeme yapılmadan süre dolduğu için rezervasyon sona erdi. Dilerseniz yeniden arama yapabilirsiniz.',
      CANCELLATION_REQUESTED: 'İptal/değişiklik talebiniz alındı ve inceleniyor.',
      CANCELLED: 'Rezervasyon iptal edildi.',
      REQUIRES_MANUAL_REVIEW:
        'Rezervasyonunuz ekibimizce inceleniyor; henüz kesin değil. Sonucu burada ve e-postayla bildireceğiz.',
    } as Partial<Record<BookingStatus, string>>,
    /** İptal talebinden sonra gelen iade durumları (headline.REFUNDED "rezervasyon yapılamadı" der; burada yanlış olur). */
    headlineAfterCancel: {
      VOID_OR_REFUND_PENDING:
        'Rezervasyonunuz iptal edildi. İade işleniyor; tamamlandığında burada göreceksiniz.',
      REFUNDED: 'Rezervasyonunuz iptal edildi ve tutarın tamamı iade edildi.',
      PARTIALLY_REFUNDED:
        'Rezervasyonunuz iptal edildi. Tarife koşullarına göre tutarın bir kısmı iade edildi.',
      REQUIRES_MANUAL_REVIEW:
        'İptal talebiniz sağlayıcıda tamamlanamadı; ekibimiz inceliyor. Sonucu burada ve e-postayla bildireceğiz.',
    },
    confirmedTitle: 'Rezervasyonunuz kesinleşti',
    confirmedCode: (ref: string | null | undefined) => `Rezervasyon kodu (PNR/voucher): ${ref}`,
    confirmedBadge: 'Kesin rezervasyon',
    loading: 'Rezervasyon durumu yükleniyor',
    loadingShort: 'Rezervasyon yükleniyor',
    returned: 'Ödeme sayfasından döndünüz; sonuç birkaç saniye içinde burada görünecek.',
    otherOffer: 'Başka bir teklif seç',
    reopenOffer: 'Teklifi yeniden aç',
    fallbackTitle: 'Rezervasyon',
    paymentLine: (label: string) => `Ödeme: ${label}`,
    idLine: (id: string, created: string) => `İşlem no: ${id} · oluşturulma ${created}`,
    polling: 'Durum otomatik olarak güncelleniyor…',
    reviewPrice: 'Yeni fiyatı incele ve onayla',
    pay: 'Ödemeye geç',
    payRetry: 'Ödemeyi tekrar dene',
    cancelRequest: 'İptal veya değişiklik talebi',
    cancelBeforePayment: 'Rezervasyonu iptal et',
    paymentResult: {
      insufficient_funds:
        'Kart bakiyesi veya limiti yetersiz. Kartınızdan tutar çekilmedi; başka bir kartla deneyebilirsiniz.',
      cancelled:
        'Ödemeden vazgeçtiniz. Kartınızdan tutar çekilmedi; dilediğinizde tekrar deneyebilirsiniz.',
      declined: 'Ödeme reddedildi. Kartınızdan tutar çekilmedi; tekrar deneyebilirsiniz.',
      '3ds_failed': '3D Secure doğrulaması tamamlanamadı. Kartınızdan tutar çekilmedi.',
    } as Record<string, string>,
    timeline: 'Zaman çizelgesi',
    timelineA11y: 'Rezervasyon zaman çizelgesi',
    listA11y: (summary: string, status: string, total: string) =>
      `${summary}. Durum: ${status}. Toplam ${total}`,
  },

  payment: {
    summary: 'Ödeme özeti',
    verifiedAt: (when: string) => ` · fiyat ${when} itibarıyla doğrulandı`,
    deadline: (when: string) => `Son ödeme zamanı: ${when} (TR saati)`,
    hostedNotice:
      'Ödeme, ödeme kuruluşunun güvenli sayfasında yapılır; kart bilgileriniz bu uygulamaya girilmez ve Fırsatmeydanı sunucularından geçmez. Bu test sürümünde yalnız deneme (sandbox) ödeme sayfası açılır, gerçek tahsilat yapılmaz.',
    go: (total: string) => `Güvenli ödeme sayfasına git (${total})`,
    goStatus: 'Rezervasyon durumuna git',
  },

  sandbox: {
    onlyMock: 'Bu sayfa yalnız mock modda kullanılabilir.',
    loading: 'Ödeme oturumu yükleniyor',
    title: 'Deneme ödeme sayfası (sandbox)',
    intro:
      'Bu sayfa ödeme kuruluşunun barındırılan ödeme sayfasını taklit eder. Gerçek ödeme alınmaz ve kart bilgisi istenmez.',
    chooseCard: 'Deneme kartı seçin',
    bankTitle: 'Banka doğrulaması (3D Secure, deneme)',
    bankIntro:
      'Gerçek ödemede bu adımda bankanız sizden onay ister. Denemede kod istenmez; sonucu düğmeyle seçin.',
    chosen: (label: string) => `Seçilen: ${label}`,
    approve: 'Doğrulamayı onayla',
    fail3ds: 'Doğrulama başarısız olsun',
    cancel: 'Ödemeden vazgeç',
    otherCard: 'Başka deneme kartı seç',
    /** Sunucudaki PAYMENT_FAILURE_NOTES ile aynı metinler */
    failed: {
      insufficient_funds: 'Kart bakiyesi veya limiti yetersiz. Kartınızdan tutar çekilmedi.',
      declined: 'Banka ödemeyi reddetti. Kartınızdan tutar çekilmedi.',
      three_ds_failed: '3D Secure doğrulaması tamamlanamadı. Kartınızdan tutar çekilmedi.',
      cancelled: 'Ödemeden vazgeçtiniz. Kartınızdan tutar çekilmedi.',
    },
    session: (id: string) => `Oturum: ${id}`,
    completed: 'Bu ödeme oturumu tamamlandı.',
    outcomes: {
      success: { label: 'Onaylanan kart', hint: 'Sağlayıcı birkaç saniye içinde onaylar.' },
      success_late_confirm: {
        label: 'Onaylanan kart, sağlayıcı onayı gecikir',
        hint: 'Rezervasyon bir süre “Sağlayıcı onayı bekleniyor” durumunda kalır.',
      },
      success_booking_failed: {
        label: 'Onaylanan kart, sağlayıcı rezervasyonu yapamaz',
        hint: 'Rezervasyon başarısız olur ve tutar iade edilir.',
      },
      insufficient_funds: {
        label: 'Bakiyesi yetersiz kart',
        hint: 'Doğrulamadan sonra bakiye yetersizliğiyle reddedilir.',
      },
      declined: { label: 'Reddedilen kart', hint: 'Doğrulamadan sonra banka işlemi reddeder.' },
    },
  },

  cancellation: {
    reasons: {
      PLAN_CHANGED: 'Planım değişti',
      HEALTH: 'Sağlık nedeni',
      PRICE: 'Fiyat',
      PROVIDER_CHANGE: 'Sağlayıcı kaynaklı değişiklik',
      OTHER: 'Diğer',
    },
    received: 'Talebiniz alındı',
    cancelledTitle: 'Rezervasyon iptal edildi',
    cancelledBody: 'Ödeme alınmadan iptal edildi; herhangi bir ücret yoktur.',
    beforePaymentNote:
      'Ödeme henüz alınmadığı için rezervasyon hemen iptal edilir ve ücret kesilmez. Değişiklik talebi yalnız kesinleşmiş rezervasyonlarda açılabilir.',
    submitCancelNow: 'Rezervasyonu iptal et',
    receivedBody: (id: string, isCancel: boolean) =>
      `Talep no: ${id}. ${isCancel ? 'İptal' : 'Değişiklik'} talebiniz incelenecek ve sonuç e-postayla bildirilecek. Talep alınması iptalin gerçekleştiği anlamına gelmez.`,
    estimate: (amount: string) => `Tahmini iade: ${amount} (kesin tutar inceleme sonrası)`,
    back: 'Rezervasyon durumuna dön',
    totalLine: (total: string, ref: string) => `Toplam: ${total} · Rezervasyon kodu: ${ref}`,
    onlyConfirmed:
      'Bu durumdaki rezervasyon için iptal veya değişiklik talebi açılamaz. Kesinleşmiş rezervasyonlarda (tahsilat sonrası) veya ödeme öncesinde açılabilir.',
    type: 'Talep türü',
    cancel: 'İptal',
    change: 'Değişiklik',
    reason: 'Neden',
    reasonRequired: 'Lütfen bir neden seçin.',
    note: 'Açıklama (isteğe bağlı)',
    changeHint: 'İstediğiniz yeni tarih/saat gibi ayrıntıları yazın.',
    refundNote:
      'İade tutarı tarife ve iptal koşuluna göre belirlenir; talep sonrası tahmini tutar gösterilir.',
    submitCancel: 'İptal talebi gönder',
    submitChange: 'Değişiklik talebi gönder',
    quoteTitle: 'İptal koşulu',
    quoteLoading: 'İptal koşulu yükleniyor',
    quoteEstimate: (amount: string) =>
      `Şimdi iptal ederseniz tahmini iade: ${amount}. Kesin tutar inceleme sonrası belirlenir.`,
    quoteUnavailable: 'İptal koşulu şu an alınamadı. Talebinizi yine de gönderebilirsiniz.',
    previousTitle: 'Önceki talepleriniz',
    requestLine: (type: string, status: string, date: string) => `${type} · ${status} · ${date}`,
    requestStatus: {
      RECEIVED: 'Alındı',
      IN_REVIEW: 'İnceleniyor',
      APPROVED: 'Onaylandı',
      REJECTED: 'Reddedildi',
      COMPLETED: 'Tamamlandı',
    } as Record<string, string>,
  },

  account: {
    title: 'Hesabınız',
    intro:
      'Giriş yaparak rezervasyon geçmişinizi ve bildirimlerinizi görebilirsiniz. Üye olmadan da rezervasyon yapabilirsiniz; misafir rezervasyonlarınız bu cihazda listelenir.',
    login: 'Giriş yap',
    register: 'Hesap oluştur',
    logout: 'Çıkış yap',
    notifications: 'Bildirimler',
    history: 'Rezervasyon geçmişi',
    historyLoading: 'Rezervasyonlar yükleniyor',
    historyEmpty: 'Henüz rezervasyonunuz yok',
    guestTitle: 'Bu cihazdaki misafir rezervasyonları',
    guestEmpty: 'Misafir olarak yaptığınız rezervasyon yok.',
    devTitle: 'Geliştirici: mock senaryoları',
    devNote:
      'Rezervasyon/ödeme uçları şu an cihaz içi mock katmandan geliyor (EXPO_PUBLIC_BOOKING_API=mock).',
    devOpen: 'Senaryoları ayarla',
    licenses: 'Açık kaynak lisansları',
    licensesIntro:
      'Uygulamada kullanılan yazı tipleri ve simgeler aşağıdaki lisanslarla dağıtılır. Lisans metinleri özgün dilinde gösterilir.',
    licenseShow: 'Lisans metnini göster',
    licenseHide: 'Lisans metnini gizle',
    email: 'E-posta',
    password: 'Parola',
    passwordHint: 'En az 10 karakter',
    fullName: 'Ad soyad',
    phoneOptional: 'Cep telefonu (isteğe bağlı)',
    toRegister: 'Hesabınız yok mu? Hesap oluşturun',
    kvkk: 'KVKK aydınlatma metnini okudum (zorunlu)',
    kvkkPending: 'Aydınlatma metninin son hali hukuki inceleme sonrası yayımlanacaktır.',
    kvkkRequired: 'Devam etmek için KVKK aydınlatma metnini onaylayın.',
    marketing: 'Kampanya e-postaları almak istiyorum (isteğe bağlı)',
    notificationsLogin: 'Bildirimler için giriş yapın',
    notificationsNote:
      'Test sürümünde e-postalar gerçekten gönderilmez; yalnız kaydedilir ve burada listelenir.',
    notificationsLoading: 'Bildirimler yükleniyor',
    notificationsEmpty: 'Henüz bildiriminiz yok',
    notificationMeta: (when: string) => `${when} · E-posta`,
    notSent: 'Gönderilmedi (test)',
    openBooking: 'Rezervasyonu aç',
  },

  developer: {
    liveMode: "Uygulama canlı rezervasyon API'siyle çalışıyor (EXPO_PUBLIC_BOOKING_API=live).",
    intro:
      'Bu ekran yalnız mock modda görünür. Rezervasyon, ödeme ve kimlik adımları cihaz içi mock katmandan gelir; ödeme sonucu sandbox ödeme sayfasındaki düğmeyle seçilir.',
    priceScenario: 'Fiyat değişimi senaryosu',
    scenarios: {
      auto: { label: 'Gerçek reprice sonucu', detail: 'API POST /offers/{id}/reprice ne derse' },
      none: { label: 'Fiyat değişmez', detail: 'Her zaman AWAITING_PAYMENT' },
      force: { label: 'Fiyat değişir', detail: 'Her rezervasyonda PRICE_CHANGED (+%6)' },
      force_twice: { label: 'Fiyat iki kez değişir', detail: 'İlk onayda 409 PRICE_CHANGED_AGAIN' },
    },
    saved: 'Kaydedildi.',
    reset: 'Mock verisini sıfırla (rezervasyonlar, kullanıcılar)',
  },

  /** Sunucu Türkçe başlık göndermediğinde kullanılan yedek hata metinleri. */
  /**
   * Personel paneli (backoffice). Kullanıcı personeldir; yine "siz" hitabı, cümle düzeninde başlık, ünlem yok.
   * "mock" yerine "test verisi"; provizyon için "ödeme alındı" denmez.
   */
  staff: {
    title: 'Personel paneli',
    entry: 'Personel girişi',
    testNotice:
      'Test ortamı: rezervasyonlar test verisidir, ödemeler deneme (sandbox) ortamındadır. Gerçek kişi verisi girmeyin.',
    login: {
      title: 'Personel girişi',
      intro:
        'Personel hesabınızla giriş yapın. Oturumunuz yalnız bu sekmede tutulur; sayfayı yenilerseniz yeniden giriş yaparsınız.',
      email: 'E-posta',
      password: 'Parola',
      submit: 'Giriş yap',
      notStaff: 'Bu hesabın personel yetkisi yok. Müşteri hesabıyla personel paneli kullanılamaz.',
    },
    mfa: {
      setupTitle: 'İki adımlı doğrulamayı kurun',
      setupIntro:
        'Panel erişimi için doğrulayıcı uygulama (TOTP) gerekiyor. Kodu doğrulayıcı uygulamanızla tarayın ya da gizli anahtarı elle girin.',
      setupStart: 'Kurulumu başlat',
      qrLabel: 'Doğrulayıcı uygulama için QR kodu',
      secretLabel: 'Gizli anahtar (elle giriş için)',
      codeLabel: '6 haneli doğrulama kodu',
      codeHint: 'Doğrulayıcı uygulamanızdaki güncel kodu girin.',
      codeInvalid: '6 haneli kodu girin.',
      activate: 'Doğrula ve etkinleştir',
      recoveryTitle: 'Kurtarma kodlarınız',
      recoveryIntro:
        'Bu 10 kod yalnız şimdi gösterilir. Her biri bir kez kullanılabilir. Güvenli bir yere kaydedin; telefonunuza erişemezseniz bunlarla giriş yaparsınız.',
      recoveryAck: 'Kodları güvenli bir yere kaydettim',
      verifyTitle: 'Doğrulama kodunu girin',
      verifyIntro: 'Doğrulayıcı uygulamanızdaki 6 haneli kodu girin.',
      verify: 'Doğrula',
      useRecovery: 'Kurtarma koduyla giriş yap',
      useTotp: 'Doğrulama koduyla giriş yap',
      recoveryLabel: 'Kurtarma kodu',
      recoveryHint: 'Biçim: XXXX-XXXX-XXXX-XXXX',
      recoveryInvalid: 'Kurtarma kodunu XXXX-XXXX-XXXX-XXXX biçiminde girin.',
      recoveryRemaining: (n: number) =>
        n <= 3
          ? `Kalan kurtarma kodu: ${n}. Yeni kod üretmeyi unutmayın.`
          : `Kalan kurtarma kodu: ${n}.`,
    },
    session: {
      signedInAs: (name: string, roles: string) => `${name} · ${roles}`,
      logout: 'Çıkış yap',
      expired: 'Oturumunuzun süresi doldu. Yeniden giriş yapın.',
      mfaAgain: 'Bu işlem için yeniden doğrulama gerekiyor.',
    },
    roles: {
      CUSTOMER: 'Müşteri',
      SUPPORT: 'Destek',
      OPERATIONS: 'Operasyon',
      FINANCE: 'Finans',
      ADMIN: 'Yönetici',
    } as Record<string, string>,
    nav: {
      bookings: 'Rezervasyonlar',
      manualReview: 'Manuel inceleme',
      refunds: 'İadeler',
      cancellations: 'İptal ve değişiklik talepleri',
      providers: 'Sağlayıcılar',
      reconciliation: 'Mutabakat',
      audit: 'Denetim kayıtları',
      home: 'Panel',
    },
    forbidden: {
      title: 'Bu ekran için yetkiniz yok',
      body: 'Rolünüz bu işlemi kapsamıyor. Gerekiyorsa yöneticinizden yetki isteyin.',
    },
    common: {
      loading: 'Yükleniyor',
      empty: 'Kayıt yok',
      more: 'Daha fazla yükle',
      refresh: 'Yenile',
      open: 'Aç',
      back: 'Panele dön',
      filter: 'Filtre',
      apply: 'Uygula',
      none: '—',
      reasonLabel: 'Gerekçe',
      reasonHint: 'En az 10 karakter. Gerekçe denetim kaydına yazılır; kişisel veri yazmayın.',
      reasonTooShort: 'Gerekçe en az 10 karakter olmalı.',
      testData: 'Test verisi',
    },
    bookings: {
      search: 'Ara (rezervasyon no, PNR veya e-posta)',
      searchHint: 'En az 3 karakter',
      status: 'Durum',
      allStatuses: 'Tümü',
      line: (summary: string, total: string) => `${summary} · ${total}`,
      meta: (id: string, email: string, created: string) => `${id} · ${email} · ${created}`,
      flight: 'Uçuş',
      hotel: 'Otel',
    },
    detail: {
      title: 'Rezervasyon ayrıntısı',
      status: 'Durum',
      payment: 'Ödeme',
      provider: 'Sağlayıcı',
      providerRef: 'Rezervasyon kodu (PNR/voucher)',
      total: 'Toplam',
      version: (v: number) => `Sürüm ${v}`,
      created: 'Oluşturulma',
      piiTitle: 'Kişisel veriler',
      piiFull: 'Açık görünüm: bu görüntüleme denetim kaydına yazıldı.',
      piiMasked: 'Rolünüz gereği maskeli görünüm.',
      contact: 'İletişim',
      travellers: 'Yolcular',
      guests: 'Misafirler',
      person: (type: string, name: string) => `${type} · ${name}`,
      document: (label: string, value: string) => `${label}: ${value}`,
      nationalId: 'TC kimlik no',
      passport: 'Pasaport',
      birthDate: 'Doğum tarihi',
      transitions: 'Durum geçmişi',
      transition: (from: string, to: string, actor: string, at: string) =>
        `${from} → ${to} · ${actor} · ${at}`,
      payments: 'Ödemeler',
      paymentLine: (status: string, amount: string, captured: string, refunded: string) =>
        `${status} · tutar ${amount} · tahsil ${captured} · iade ${refunded}`,
      primary: 'asıl ödeme',
      secondary: 'ikinci ödeme',
      refunds: 'İadeler',
      cancellations: 'İptal/değişiklik talepleri',
      outbox: 'Arka plan işleri',
      notifications: 'Bildirimler (test, gönderilmez)',
      audit: 'Son denetim kayıtları',
    },
    resolution: {
      title: 'Manuel çözüm',
      intro:
        'Rezervasyon manuel incelemede. Sağlayıcı ve ödeme kayıtlarını kontrol ettikten sonra hedef durumu seçin.',
      target: 'Hedef durum',
      providerRef: 'Sağlayıcıda doğrulanmış PNR/voucher',
      providerRefHint: '4–64 karakter; harf, rakam ve tire.',
      providerRefRequired:
        'Onaylandı çözümü için sağlayıcıda doğrulanmış rezervasyon kodu gerekir.',
      submit: (to: string) => `Çözümü uygula: ${to}`,
      done: (to: string) => `Rezervasyon "${to}" durumuna alındı.`,
      conflict:
        'Rezervasyon bu arada değişti. Güncel hâli yüklendi; kararınızı yeniden gözden geçirin.',
      noOptions: 'Bu rezervasyon için uygulanabilir manuel çözüm yok.',
      notAllowed: 'Manuel çözüm yalnız Operasyon ve Yönetici rolleriyle yapılabilir.',
    },
    review: {
      title: 'Manuel inceleme kuyruğu',
      reason: (code: string) => `Neden: ${code}`,
      since: (at: string) => `İncelemede: ${at}`,
      options: (list: string) => `Olası çözümler: ${list}`,
      empty: 'İncelemede bekleyen rezervasyon yok.',
      deadLetters: 'Tamamlanamayan arka plan işleri',
      deadLetter: (topic: string, booking: string, attempts: number) =>
        `${topic} · ${booking} · ${attempts} deneme`,
    },
    refunds: {
      title: 'İadeler',
      requestTitle: 'İade talebi oluştur',
      amount: 'Tutar (TL)',
      amountHint: (max: string) =>
        `Örnek: 150,00. En fazla ${max} (tahsil edilip iade edilmemiş tutar).`,
      amountInvalid: 'Geçerli bir tutar girin (ör. 150,00).',
      reasonCode: 'İade nedeni',
      reasonCodes: {
        GOODWILL: 'Gönül alma',
        PROVIDER_REFUND: 'Sağlayıcı iadesi',
        SERVICE_FAILURE: 'Hizmet aksaması',
        OTHER: 'Diğer',
      } as Record<string, string>,
      note: 'Not',
      submit: 'İade talebi gönder',
      requested:
        'İade talebi oluşturuldu. Finans veya yönetici onayından sonra deneme (sandbox) ortamında işlenir.',
      statuses: {
        AWAITING_APPROVAL: 'Onay bekliyor',
        PENDING: 'İşleniyor',
        SUCCEEDED: 'Tamamlandı',
        FAILED: 'Başarısız',
        REJECTED: 'Reddedildi',
      } as Record<string, string>,
      filterDefault: 'Açık olanlar',
      line: (amount: string, status: string, booking: string) =>
        `${amount} · ${status} · ${booking}`,
      meta: (reason: string, by: string, at: string) => `${reason} · talep eden ${by} · ${at}`,
      approve: 'Onayla',
      reject: 'Reddet',
      decisionNote: 'Karar notu',
      ownRequest: 'Bu talebi siz oluşturdunuz. Dört göz kuralı gereği başka bir yetkili onaylar.',
      approved: 'İade onaylandı ve işleme alındı.',
      rejected: 'İade talebi reddedildi.',
      notAllowed: 'İade talebi yalnız Destek, Operasyon ve Yönetici rolleriyle oluşturulabilir.',
    },
    cancellations: {
      title: 'İptal ve değişiklik talepleri',
      types: { CANCEL: 'İptal', CHANGE: 'Değişiklik' } as Record<string, string>,
      statuses: {
        RECEIVED: 'Alındı',
        IN_REVIEW: 'İnceleniyor',
        APPROVED: 'Onaylandı',
        REJECTED: 'Reddedildi',
        COMPLETED: 'Tamamlandı',
      } as Record<string, string>,
      filterOpen: 'Açık talepler',
      line: (type: string, status: string, booking: string) => `${type} · ${status} · ${booking}`,
      estimate: (amount: string) => `Tahmini iade: ${amount}`,
      decisions: { APPROVE: 'Onayla', REJECT: 'Reddet', COMPLETE: 'Tamamlandı say' } as Record<
        string,
        string
      >,
      decide: 'Karar ver',
      decided: 'Karar kaydedildi.',
      notAllowed: 'Talep kararı yalnız Operasyon ve Yönetici rolleriyle verilebilir.',
    },
    providers: {
      title: 'Sağlayıcılar',
      checkedAt: (at: string) => `Son kontrol: ${at}`,
      statuses: {
        up: 'Çalışıyor',
        degraded: 'Yavaş',
        down: 'Erişilemiyor',
        unknown: 'Bilinmiyor',
      } as Record<string, string>,
      circuit: (c: string) => `Devre: ${c}`,
      latency: (ms: number | null) => (ms === null ? 'Gecikme: —' : `Gecikme: ${ms} ms`),
      failures: (n: number) => `Art arda hata: ${n}`,
      capabilities: (list: string) => `Desteklenen: ${list}`,
    },
    reconciliation: {
      title: 'Mutabakat',
      intro:
        'Rezervasyon ve deneme (sandbox) ödeme kayıtlarının karşılaştırması. Rapor test verisi üzerindedir.',
      from: 'Başlangıç (GG.AA.YYYY)',
      to: 'Bitiş (GG.AA.YYYY)',
      rangeInvalid: 'Tarihleri GG.AA.YYYY biçiminde girin; bitiş başlangıçtan sonra olmalı.',
      rangeTooLong: 'Aralık en fazla 31 gün olabilir.',
      run: 'Raporu getir',
      totals: (bookings: number, payments: number, refunds: number) =>
        `${bookings} rezervasyon · ${payments} ödeme · ${refunds} iade`,
      captured: 'Tahsil edilen',
      refunded: 'İade edilen',
      net: 'Net',
      authorizedOpen: 'Açık provizyon',
      truncated: 'Rapor 5.000 rezervasyon sınırına ulaştı; aralığı daraltın.',
      mismatches: 'Uyuşmazlıklar',
      noMismatch: 'Uyuşmazlık yok.',
      severity: { HIGH: 'Yüksek', MEDIUM: 'Orta' } as Record<string, string>,
    },
    audit: {
      title: 'Denetim kayıtları',
      intro: 'Salt okunur. Kayıtlarda kişisel veri maskelidir.',
      entityType: 'Kayıt türü',
      entityId: 'Kayıt kimliği',
      action: 'Eylem',
      line: (action: string, entity: string, actor: string, at: string) =>
        `${action} · ${entity} · ${actor} · ${at}`,
    },
  },

  errors: {
    byCode: {
      NETWORK_ERROR: 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
      ALL_PROVIDERS_FAILED:
        'Şu anda hiçbir sağlayıcıdan yanıt alınamadı. Birkaç dakika sonra tekrar deneyin.',
      OFFER_NOT_FOUND: 'Bu teklif artık bulunamıyor. Lütfen yeniden arama yapın.',
      OFFER_SOLD_OUT: 'Bu teklif için yer kalmadı. Lütfen başka bir seçenek seçin.',
      PRICE_CHANGED_AGAIN:
        'Fiyat yeniden değişti. Lütfen yeni tutarı kontrol edip tekrar onaylayın.',
      PRICE_REVALIDATION_REQUIRED:
        'Fiyatın geçerlilik süresi doldu. Güncel fiyatı yeniden doğrulamak için teklifi yeniden açın.',
      PRICE_CHANGE_NOT_ACCEPTED: 'Devam etmeden önce yeni fiyatı onaylamanız gerekiyor.',
      BOOKING_EXPIRED: 'Ödeme süresi dolduğu için rezervasyon düştü. Yeniden arama yapın.',
      BOOKING_ALREADY_PAID: 'Bu rezervasyonun ödemesi zaten alınmış.',
      CANCELLATION_NOT_ALLOWED:
        'Bu rezervasyon için şu anda iptal veya değişiklik talebi açılamaz.',
      OFFER_NO_LONGER_AVAILABLE: 'Bu teklif artık sunulmuyor. Yeniden arama yapın.',
      OFFER_CONDITIONS_CHANGED: 'Teklifin koşulları değişti. Teklifi yeniden inceleyin.',
      PROVIDER_UNAVAILABLE: 'Fiyat sağlayıcıda doğrulanamadı. Birkaç dakika sonra tekrar deneyin.',
      IDEMPOTENCY_KEY_IN_PROGRESS: 'Önceki isteğiniz hâlâ işleniyor. Birkaç saniye bekleyin.',
      IDEMPOTENCY_KEY_REUSED:
        'Bu işlem daha önce farklı bilgilerle gönderilmiş. Sayfayı yenileyip tekrar deneyin.',
      UNAUTHORIZED: 'Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.',
      INVALID_CREDENTIALS: 'E-posta veya parola hatalı.',
      TOO_MANY_REQUESTS: 'Çok fazla istek gönderildi. Biraz bekleyip tekrar deneyin.',
      VALIDATION_ERROR: 'Girdiğiniz bilgilerin bazıları geçersiz. İşaretli alanları kontrol edin.',
      FORBIDDEN: 'Bu işlem için yetkiniz yok.',
      MFA_REQUIRED: 'Bu işlem için iki adımlı doğrulama gerekiyor.',
      MFA_INVALID_CODE: 'Kod doğrulanamadı. Doğrulayıcı uygulamadaki güncel kodu girin.',
      MFA_ALREADY_ENABLED: 'İki adımlı doğrulama zaten etkin. Doğrulama koduyla giriş yapın.',
      MFA_NOT_ENABLED: 'İki adımlı doğrulama henüz kurulmamış. Önce kurulumu tamamlayın.',
      MFA_SETUP_NOT_STARTED: 'Kurulum başlatılmamış ya da süresi doldu. Kurulumu yeniden başlatın.',
      INVALID_REFRESH_TOKEN: 'Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.',
      REFRESH_TOKEN_REUSED: 'Güvenlik nedeniyle oturum kapatıldı. Lütfen yeniden giriş yapın.',
      BOOKING_NOT_FOUND: 'Rezervasyon bulunamadı.',
      BOOKING_VERSION_CONFLICT:
        'Rezervasyon bu arada değişti. Güncel durumu yükleyip kararınızı yeniden gözden geçirin.',
      INVALID_BOOKING_STATE: 'Bu işlem rezervasyonun şu anki durumunda yapılamaz.',
      PROVIDER_REFERENCE_MISSING:
        'Onaylandı çözümü için sağlayıcıda doğrulanmış rezervasyon kodu gerekir.',
      MONEY_STILL_HELD:
        'Ödeme kuruluşunda tutulan para var. Önce iade/iptal işleniyor durumuna alın.',
      PAYMENT_NOT_CAPTURED: 'Asıl ödeme tahsil edilmemiş; bu çözüm uygulanamaz.',
      PAYMENT_NOT_HELD: 'İade veya iptal edilecek tutulan bir ödeme yok.',
      NOTHING_TO_COMPENSATE: 'Telafi edilecek ödeme yok.',
      FOUR_EYES_REQUIRED: 'Dört göz kuralı: kendi oluşturduğunuz iade talebini onaylayamazsınız.',
      REFUND_EXCEEDS_CAPTURED: 'İade tutarı tahsil edilen ve henüz iade edilmemiş tutarı aşıyor.',
      REFUND_NOT_AWAITING_APPROVAL: 'Bu iade talebi artık onay beklemiyor.',
      REFUND_NOT_FOUND: 'İade kaydı bulunamadı.',
      CANCELLATION_NOT_FOUND: 'Talep bulunamadı.',
      INVALID_REQUEST_STATE: 'Talep bu karar için uygun durumda değil.',
    } as Record<string, string>,
    byStatus: {
      401: 'Bu işlem için giriş yapmanız gerekiyor.',
      404: 'Aradığınız kayıt bulunamadı.',
      409: 'Bu işlem, kaydın şu anki durumunda yapılamıyor. Sayfayı yenileyip güncel durumu kontrol edin.',
      422: 'Girdiğiniz bilgilerin bazıları geçersiz. İşaretli alanları kontrol edin.',
      429: 'Çok fazla istek gönderildi. Lütfen biraz bekleyip tekrar deneyin.',
      503: 'Hizmet geçici olarak kullanılamıyor. Lütfen tekrar deneyin.',
    } as Record<number, string>,
    unexpected: 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.',
    requestId: (id: string) => `İstek kimliği: ${id}`,
    retryIn: (s: number) => `${s} sn sonra tekrar deneyebilirsiniz.`,
  },
} as const;

export type Catalog = typeof tr;
