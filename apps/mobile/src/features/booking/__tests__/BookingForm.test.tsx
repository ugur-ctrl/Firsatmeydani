import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '@/i18n/tr';
import { flight, flightDetail, hotelDetail, room } from '@/test/fixtures';
import { BookingForm, firstInvalidField } from '../BookingForm';

const lower = (t: 'ADT' | 'CHD' | 'INF') => tr.pax.label[t].toLocaleLowerCase('tr-TR');
const NOW = new Date('2026-12-18T10:00:00.000Z');
// Uçuş 2027-01-15

async function type(testID: string, text: string) {
  await fireEvent.changeText(screen.getByTestId(testID), text);
}
async function submit() {
  await fireEvent.press(screen.getByTestId('rezervasyon-olustur'));
}
async function fillContact() {
  await type('iletisim-eposta', 'ayse@example.com');
  await type('iletisim-telefon', '0555 123 45 67');
}

describe('BookingForm — yolcu bilgileri doğrulaması', () => {
  it('boş formda gönderim yapılmaz ve Türkçe hata özeti gösterilir', async () => {
    const onSubmit = jest.fn();
    await render(<BookingForm detail={flightDetail()} onSubmit={onSubmit} now={NOW} />);
    expect(screen.queryByTestId('form-hata-ozeti')).toBeNull();
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId('form-hata-ozeti')).toHaveTextContent(
      tr.bookingForm.errorSummary(2),
      {
        exact: false,
      },
    );
    expect(screen.getByText(tr.validation.required(tr.bookingForm.firstName))).toBeTruthy();
    expect(screen.getByText(tr.validation.birthRequired)).toBeTruthy();
    expect(screen.getByText(tr.validation.email)).toBeTruthy();
  });

  it('FG-02: hata özeti formun üstünde, role=alert; bölüm bağlantısı ilk hatalı alana odaklanır', async () => {
    const scrollTo = jest.fn();
    const scrollRef = { current: { scrollTo } } as never;
    await render(
      <BookingForm detail={flightDetail()} onSubmit={jest.fn()} now={NOW} scrollRef={scrollRef} />,
    );
    await type('yolcu-0-ad', 'Ayşe');
    await submit();
    const summary = screen.getByTestId('form-hata-ozeti');
    expect(summary.props.role).toBe('alert');
    expect(scrollTo).toHaveBeenCalled();
    // Alan hataları kibar (polite) kalır; "alert" yalnız özette.
    expect(
      screen.getByText(tr.validation.required(tr.bookingForm.lastName)).props
        .accessibilityLiveRegion,
    ).toBe('polite');
    // Alttaki hatırlatma duyurulmaz.
    expect(screen.getByTestId('form-hata-hatirlatma').props.role).toBeUndefined();
    const link = screen.getByTestId('hata-baglanti-t0');
    expect(link).toHaveTextContent(tr.bookingForm.travellerTitle(1, tr.pax.label.ADT));
    expect(screen.getByTestId('hata-baglanti-c')).toBeTruthy();
    await fireEvent(screen.getByTestId('rezervasyon-formu'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 100, width: 320, height: 2000 } },
    });
    await fireEvent(screen.getByTestId('bolum-c'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 900, width: 320, height: 300 } },
    });
    scrollTo.mockClear();
    await fireEvent.press(screen.getByTestId('hata-baglanti-c'));
    expect(scrollTo).toHaveBeenCalledWith({ y: 1000, animated: true });
  });

  it('FG-02: özet bağlantısının odaklanacağı ilk hatalı alan alan sırasına göre seçilir', () => {
    const order = ['firstName', 'lastName', 'birthDate'];
    expect(firstInvalidField({ birthDate: 'x', lastName: 'y' }, order)).toBe('lastName');
    expect(firstInvalidField({}, order)).toBeUndefined();
  });

  it('FG-14: doğum tarihi yazarken noktalar eklenir, yer tutucu yok', async () => {
    await render(<BookingForm detail={flightDetail()} onSubmit={jest.fn()} now={NOW} />);
    await type('yolcu-0-dogum', '05031990');
    const input = screen.getByTestId('yolcu-0-dogum');
    expect(input.props.value).toBe('05.03.1990');
    expect(input.props.placeholder).toBeUndefined();
    expect(input.props.autoComplete).toBe('birthdate-full');
  });

  it('çocuk yolcu alanına yetişkin yaşı girilirse ADT/CHD uyumsuzluğu bildirilir', async () => {
    const f = flight({ passengers: { adults: 1, children: 1, infants: 0 } });
    const onSubmit = jest.fn();
    await render(<BookingForm detail={flightDetail(f)} onSubmit={onSubmit} now={NOW} />);
    await type('yolcu-0-ad', 'Ayşe');
    await type('yolcu-0-soyad', 'Yılmaz');
    await type('yolcu-0-dogum', '01.02.1990');
    await type('yolcu-1-ad', 'Can');
    await type('yolcu-1-soyad', 'Yılmaz');
    await type('yolcu-1-dogum', '01.02.2000'); // uçuşta 26 yaşında → yetişkin
    await fillContact();
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      screen.getByText(tr.validation.paxMismatch(26, lower('ADT'), lower('CHD'))),
    ).toBeTruthy();
  });

  it('bebek (INF) alanı 2 yaş altını ister', async () => {
    const f = flight({ passengers: { adults: 1, children: 0, infants: 1 } });
    await render(<BookingForm detail={flightDetail(f)} onSubmit={jest.fn()} now={NOW} />);
    await type('yolcu-1-dogum', '10.01.2024'); // uçuşta 3 yaşında → çocuk
    await submit();
    expect(screen.getByText(tr.validation.paxMismatch(3, lower('CHD'), lower('INF')))).toBeTruthy();
  });

  it('dış hat uçuşta pasaport zorunlu; iç hatta pasaport alanı yok', async () => {
    await render(<BookingForm detail={flightDetail()} onSubmit={jest.fn()} now={NOW} />);
    expect(screen.queryByTestId('yolcu-0-pasaport')).toBeNull();
    expect(screen.getByText(tr.bookingForm.domesticNotice)).toBeTruthy();
  });

  it('dış hat: pasaport eksikse hata, tamamlanınca sözleşmeye uygun gövde gönderilir', async () => {
    const f = flight({ origin: 'IST', destination: 'BER' });
    const onSubmit = jest.fn();
    await render(<BookingForm detail={flightDetail(f)} onSubmit={onSubmit} now={NOW} />);
    expect(screen.getByText(tr.bookingForm.intlNotice)).toBeTruthy();
    await type('yolcu-0-ad', 'Ayşe');
    await type('yolcu-0-soyad', 'Yılmaz');
    await type('yolcu-0-dogum', '01.02.1990');
    await fillContact();
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(tr.validation.passportRequired)).toBeTruthy();
    expect(screen.getByText(tr.validation.passportExpiryRequired)).toBeTruthy();

    await type('yolcu-0-pasaport', 'u1234567');
    await type('yolcu-0-pasaport-gecerlilik', '01.01.2027'); // uçuştan önce bitiyor
    await type('yolcu-0-pasaport-ulke', 'tr');
    await submit();
    expect(screen.getByText(tr.validation.passportExpired)).toBeTruthy();

    await type('yolcu-0-pasaport-gecerlilik', '01.01.2031');
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toEqual({
      offerId: f.offerId,
      contact: { email: 'ayse@example.com', phone: '+905551234567' },
      travellers: [
        {
          type: 'ADT',
          firstName: 'Ayşe',
          lastName: 'Yılmaz',
          birthDate: '1990-02-01',
          nationality: 'TR',
          passport: { number: 'U1234567', expiryDate: '2031-01-01', issuingCountry: 'TR' },
        },
      ],
    });
  });

  it('geçersiz T.C. kimlik numarası reddedilir', async () => {
    await render(<BookingForm detail={flightDetail()} onSubmit={jest.fn()} now={NOW} />);
    await type('yolcu-0-tckn', '12345678901');
    await submit();
    expect(screen.getByText(tr.validation.nationalId)).toBeTruthy();
  });
});

describe('BookingForm — otel konukları', () => {
  it('konuk ad/soyad ister; çocuk yaşı teklifteki doluluktan gelir', async () => {
    const r = room({ adults: 1, childAges: [7] });
    const onSubmit = jest.fn();
    await render(<BookingForm detail={hotelDetail(r)} onSubmit={onSubmit} now={NOW} />);
    expect(
      screen.getByText(tr.bookingForm.guestTitle(2, tr.bookingForm.guestChild(7))),
    ).toBeTruthy();
    await type('konuk-0-ad', 'Ayşe');
    await type('konuk-0-soyad', 'Yılmaz');
    await type('konuk-1-ad', 'Can');
    await type('konuk-1-soyad', 'Yılmaz');
    await fillContact();
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({
      offerId: r.offerId,
      contact: { email: 'ayse@example.com', phone: '+905551234567' },
      guests: [
        { type: 'ADULT', firstName: 'Ayşe', lastName: 'Yılmaz' },
        { type: 'CHILD', firstName: 'Can', lastName: 'Yılmaz', age: 7 },
      ],
    });
  });
});
