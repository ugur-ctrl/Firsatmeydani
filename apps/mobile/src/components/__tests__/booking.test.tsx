import type { Booking } from '@firsatmeydani/api-client';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '@/i18n/tr';
import { tl } from '@/test/fixtures';
import { BookingHeadline, PriceChangeConfirm, Timeline } from '../booking';

function booking(o: Partial<Booking> = {}): Booking {
  return {
    id: 'bkg_1',
    productType: 'FLIGHT',
    status: 'BOOKING_PENDING',
    paymentStatus: 'AUTHORIZED',
    isConfirmed: false,
    summary: 'İstanbul → Antalya',
    offerId: 'fo_1',
    provider: { id: 'mock-ucus-a', name: 'Deneme Uçuş A', mock: true },
    total: tl(250000),
    priceChange: null,
    priceVerifiedAt: '2026-12-18T10:00:00.000Z',
    providerReference: null,
    expiresAt: null,
    timeline: [
      { status: 'AWAITING_PAYMENT', at: '2026-12-18T10:00:00.000Z', note: null },
      { status: 'PAYMENT_AUTHORIZED', at: '2026-12-18T10:01:00.000Z', note: null },
      { status: 'BOOKING_PENDING', at: '2026-12-18T10:01:05.000Z', note: 'Sağlayıcıya iletildi' },
    ],
    createdAt: '2026-12-18T10:00:00.000Z',
    updatedAt: '2026-12-18T10:01:05.000Z',
    ...o,
  } as Booking;
}

describe('PriceChangeConfirm (PRICE_CHANGED ekranı)', () => {
  it('eski ve yeni toplamı yan yana, farkı ve tutarlı onay düğmesini gösterir', async () => {
    const onAccept = jest.fn();
    const onDecline = jest.fn();
    await render(
      <PriceChangeConfirm
        previousTotal={tl(250000)}
        newTotal={tl(265000)}
        onAccept={onAccept}
        onDecline={onDecline}
      />,
    );
    expect(screen.getByTestId('eski-toplam')).toHaveTextContent('2.500,00\u00a0TL');
    expect(screen.getByTestId('yeni-toplam')).toHaveTextContent('2.650,00\u00a0TL');
    expect(screen.getByTestId('fiyat-farki')).toHaveTextContent(/Fiyat 150,00 TL arttı/);
    expect(screen.queryByTestId('fiyat-yeniden-degisti')).toBeNull();
    const accept = screen.getByTestId('fiyati-onayla');
    expect(accept).toHaveAccessibleName(tr.priceChange.accept('2.650,00\u00a0TL'));
    await fireEvent.press(accept);
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onDecline).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('vazgec'));
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it('fiyat düşerse düşüşü söyler', async () => {
    await render(
      <PriceChangeConfirm
        previousTotal={tl(250000)}
        newTotal={tl(240000)}
        onAccept={jest.fn()}
        onDecline={jest.fn()}
      />,
    );
    expect(screen.getByTestId('fiyat-farki')).toHaveTextContent(/100,00 TL düştü/);
  });

  it('PRICE_CHANGED_AGAIN sonrası uyarı ve yeni tutarla tekrar sorar', async () => {
    await render(
      <PriceChangeConfirm
        previousTotal={tl(265000)}
        newTotal={tl(270300)}
        changedAgain
        onAccept={jest.fn()}
        onDecline={jest.fn()}
      />,
    );
    expect(screen.getByTestId('fiyat-yeniden-degisti')).toHaveTextContent(
      tr.priceChange.changedAgain,
    );
    expect(screen.getByTestId('fiyati-onayla')).toHaveAccessibleName(
      tr.priceChange.accept('2.703,00\u00a0TL'),
    );
  });
});

describe('BookingHeadline (isConfirmed kuralı)', () => {
  it.each([
    ['BOOKING_PENDING', false],
    ['PAYMENT_AUTHORIZED', false],
    ['CONFIRMED', false],
    ['CAPTURED', false],
    ['AWAITING_PAYMENT', false],
  ] as const)('%s ve isConfirmed=%s iken "kesin" denmez', async (status, isConfirmed) => {
    await render(<BookingHeadline booking={booking({ status, isConfirmed })} />);
    expect(screen.queryByTestId('kesin-rezervasyon')).toBeNull();
    expect(screen.queryByText(tr.bookingStatus.confirmedTitle)).toBeNull();
    expect(screen.getByTestId('rezervasyon-durum-mesaji')).toBeTruthy();
  });

  it('yalnız isConfirmed === true iken kesin rezervasyon ve kod gösterilir', async () => {
    await render(
      <BookingHeadline
        booking={booking({ status: 'CAPTURED', isConfirmed: true, providerReference: 'MCK7Q2' })}
      />,
    );
    expect(screen.getByTestId('kesin-rezervasyon')).toBeTruthy();
    expect(screen.getByText(tr.bookingStatus.confirmedTitle)).toBeTruthy();
    expect(screen.getByText(/MCK7Q2/)).toBeTruthy();
  });

  it('FG-01: durum mesajı canlı bölge; başarısızlıkta assertive', async () => {
    await render(<BookingHeadline booking={booking({ status: 'BOOKING_PENDING' })} />);
    expect(screen.getByTestId('rezervasyon-durum-mesaji').props.accessibilityLiveRegion).toBe(
      'polite',
    );
    await render(<BookingHeadline booking={booking({ status: 'PAYMENT_FAILED' })} />);
    const failed = screen.getByTestId('rezervasyon-durum-mesaji');
    expect(failed.props.accessibilityLiveRegion).toBe('assertive');
    expect(failed.props.role).toBe('alert');
    await render(<BookingHeadline booking={booking({ status: 'CAPTURED', isConfirmed: true })} />);
    expect(screen.getByTestId('kesin-rezervasyon').props.accessibilityLiveRegion).toBe('polite');
  });

  it('FG-15: ödeme dönüş notu durum mesajıyla aynı kutuda; PNR seçilebilir', async () => {
    await render(
      <BookingHeadline
        booking={booking({ status: 'BOOKING_PENDING' })}
        note={tr.bookingStatus.returned}
      />,
    );
    expect(screen.getByTestId('rezervasyon-durum-mesaji')).toHaveTextContent(
      new RegExp(`${tr.bookingStatus.headline.BOOKING_PENDING}.*Ödeme sayfasından döndünüz`),
    );
    await render(
      <BookingHeadline
        booking={booking({ status: 'CAPTURED', isConfirmed: true, providerReference: 'PNR123' })}
      />,
    );
    expect(screen.getByTestId('rezervasyon-kodu').props.selectable).toBe(true);
  });

  it('isConfirmed truthy ama true değilse (ör. "true" dizgesi) kesin sayılmaz', async () => {
    await render(
      <BookingHeadline booking={booking({ isConfirmed: 'true' as unknown as boolean })} />,
    );
    expect(screen.queryByTestId('kesin-rezervasyon')).toBeNull();
  });

  it('BOOKING_FAILED → iade mesajı', async () => {
    await render(<BookingHeadline booking={booking({ status: 'BOOKING_FAILED' })} />);
    expect(screen.getByTestId('rezervasyon-durum-mesaji')).toHaveTextContent(
      tr.bookingStatus.headline.BOOKING_FAILED!,
    );
  });
});

describe('BookingHeadline — iptal sonrası iade', () => {
  const afterCancel = (o: Partial<Booking>) =>
    booking({
      timeline: [
        { status: 'FULFILLED', at: '2026-12-18T10:02:00.000Z' },
        { status: 'CANCELLATION_REQUESTED', at: '2026-12-18T10:03:00.000Z' },
      ],
      ...o,
    });

  it('kısmi iade: "rezervasyon yapılamadı" denmez, iptal ve kısmi iade söylenir', async () => {
    await render(
      <BookingHeadline
        booking={afterCancel({ status: 'REFUNDED', paymentStatus: 'PARTIALLY_REFUNDED' })}
      />,
    );
    expect(screen.getByTestId('rezervasyon-durum-mesaji')).toHaveTextContent(
      tr.bookingStatus.headlineAfterCancel.PARTIALLY_REFUNDED,
    );
  });

  it('tam iade: iptal edildi ve tutarın tamamı iade edildi', async () => {
    await render(
      <BookingHeadline booking={afterCancel({ status: 'REFUNDED', paymentStatus: 'REFUNDED' })} />,
    );
    expect(screen.getByTestId('rezervasyon-durum-mesaji')).toHaveTextContent(
      tr.bookingStatus.headlineAfterCancel.REFUNDED,
    );
  });

  it('iptal talebi yoksa REFUNDED = rezervasyon yapılamadı', async () => {
    await render(<BookingHeadline booking={booking({ status: 'REFUNDED' })} />);
    expect(screen.getByTestId('rezervasyon-durum-mesaji')).toHaveTextContent(
      tr.bookingStatus.headline.REFUNDED!,
    );
  });
});

describe('Timeline', () => {
  it('olayları sırayla Türkçe etiket ve TR saatiyle listeler', async () => {
    await render(<Timeline booking={booking()} />);
    expect(screen.getByText(tr.bookingStatus.labels.AWAITING_PAYMENT)).toBeTruthy();
    expect(screen.getByText(tr.bookingStatus.labels.BOOKING_PENDING)).toBeTruthy();
    expect(screen.getByText('Sağlayıcıya iletildi')).toBeTruthy();
    expect(screen.getAllByText(/13:01/)).toHaveLength(2); // 10:01Z → TR 13:01
  });
});
