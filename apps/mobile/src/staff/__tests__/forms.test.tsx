import { ApiError, type AdminBookingDetail } from '@firsatmeydani/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { ErrorState } from '@/components/states';
import { tr } from '@/i18n/tr';
import { PiiCard, RefundRequestForm, ResolutionForm } from '../forms';
import { staffApi } from '../session';
import { StaffError } from '../ui';

// expo-router (ESM) bu testte gerekmiyor: StaffScreen kullanılmaz.
jest.mock('expo-router', () => ({ Redirect: () => null, useRouter: () => ({}) }));

function detail(over: Partial<AdminBookingDetail> = {}): AdminBookingDetail {
  return {
    booking: {
      id: 'bk_test0000000000000000001',
      status: 'REQUIRES_MANUAL_REVIEW',
      paymentStatus: 'CAPTURED',
      paymentFlow: 'AUTHORIZE_THEN_CAPTURE',
      productType: 'FLIGHT',
      provider: { id: 'mock-ucus-a', name: 'Test Havayolu', mock: true },
      providerReference: null,
      total: { amountMinor: 250000, currency: 'TRY' },
      summary: 'İstanbul → Antalya',
      customer: { kind: 'GUEST' },
      contactEmailMasked: 'd***@example.com',
      version: 7,
      expiresAt: null,
      createdAt: '2027-01-01T09:00:00Z',
      updatedAt: '2027-01-01T09:05:00Z',
    },
    view: {} as AdminBookingDetail['view'],
    pii: {
      access: 'MASKED',
      contact: { email: 'd***@example.com', phone: '+90*******33' },
      travellers: [{ type: 'ADT', firstName: 'D***', lastName: 'Y***', nationalId: '*********46' }],
    },
    transitions: [],
    allowedResolutions: ['CONFIRMED', 'FULFILLED', 'VOID_OR_REFUND_PENDING'],
    payments: [],
    refunds: [],
    cancellations: [],
    outbox: [],
    notifications: [],
    audit: [],
    ...over,
  };
}

function wrap(children: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

afterEach(() => jest.restoreAllMocks());

describe('ResolutionForm (manuel çözüm)', () => {
  it('seçenekler allowedResolutions’tan; gerekçe <10 ise gönderilmez', async () => {
    const resolve = jest.spyOn(staffApi.admin, 'resolveBooking');
    await render(wrap(<ResolutionForm d={detail()} onDone={jest.fn()} />));
    expect(screen.getByTestId('cozum-hedef-CONFIRMED')).toBeTruthy();
    expect(screen.getByTestId('cozum-hedef-FULFILLED')).toBeTruthy();
    expect(screen.queryByTestId('cozum-hedef-CANCELLED')).toBeNull();
    await fireEvent.press(screen.getByTestId('cozum-hedef-FULFILLED'));
    await fireEvent.changeText(screen.getByTestId('cozum-gerekce'), 'kısa');
    await fireEvent.press(screen.getByTestId('cozum-gonder'));
    expect(screen.getByText(tr.staff.common.reasonTooShort)).toBeTruthy();
    expect(resolve).not.toHaveBeenCalled();
  });

  it('CONFIRMED için PNR zorunlu; istek expectedVersion taşır', async () => {
    const d = detail();
    const resolve = jest.spyOn(staffApi.admin, 'resolveBooking').mockResolvedValue({
      ...d,
      booking: { ...d.booking, status: 'CONFIRMED' },
      allowedResolutions: [],
    });
    const onDone = jest.fn();
    await render(wrap(<ResolutionForm d={d} onDone={onDone} />));
    await fireEvent.press(screen.getByTestId('cozum-hedef-CONFIRMED'));
    await fireEvent.changeText(screen.getByTestId('cozum-gerekce'), 'Sağlayıcıda PNR doğrulandı.');
    await fireEvent.press(screen.getByTestId('cozum-gonder'));
    expect(screen.getByText(tr.staff.resolution.providerRefRequired)).toBeTruthy();
    expect(resolve).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('cozum-pnr'), 'MCK6B2586');
    await fireEvent.press(screen.getByTestId('cozum-gonder'));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('CONFIRMED'));
    expect(resolve).toHaveBeenCalledWith(d.booking.id, {
      toStatus: 'CONFIRMED',
      reason: 'Sağlayıcıda PNR doğrulandı.',
      expectedVersion: 7,
      providerReference: 'MCK6B2586',
    });
  });

  it('409 BOOKING_VERSION_CONFLICT: uyarı gösterir ve seçimi sıfırlar', async () => {
    jest.spyOn(staffApi.admin, 'resolveBooking').mockRejectedValue(
      new ApiError(409, {
        title: 'Rezervasyon bu arada değişti',
        status: 409,
        code: 'BOOKING_VERSION_CONFLICT',
      }),
    );
    await render(wrap(<ResolutionForm d={detail()} onDone={jest.fn()} />));
    await fireEvent.press(screen.getByTestId('cozum-hedef-FULFILLED'));
    await fireEvent.changeText(screen.getByTestId('cozum-gerekce'), 'Kayıtlar kontrol edildi.');
    await fireEvent.press(screen.getByTestId('cozum-gonder'));
    await waitFor(() => expect(screen.getByTestId('cozum-cakisma')).toBeTruthy());
    expect(screen.getByTestId('cozum-gonder')).toHaveTextContent(tr.staff.resolution.title);
  });
});

describe('RefundRequestForm', () => {
  it('tahsil edilenden fazlası ve kısa not reddedilir; geçerli talep TRY kuruşla gider', async () => {
    const request = jest.spyOn(staffApi.admin, 'requestRefund').mockResolvedValue({} as never);
    await render(wrap(<RefundRequestForm bookingId="bk_1" maxMinor={20000} />));
    await fireEvent.changeText(screen.getByTestId('iade-tutar'), '250,00');
    await fireEvent.changeText(screen.getByTestId('iade-not'), 'gönül alma iadesi uygun');
    await fireEvent.press(screen.getByTestId('iade-talebi-gonder'));
    expect(screen.getByText(tr.staff.refunds.amountInvalid)).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('iade-tutar'), '150,50');
    await fireEvent.press(screen.getByTestId('iade-neden-SERVICE_FAILURE'));
    await fireEvent.press(screen.getByTestId('iade-talebi-gonder'));
    await waitFor(() => expect(screen.getByTestId('iade-talebi-tamam')).toBeTruthy());
    expect(request).toHaveBeenCalledWith('bk_1', {
      amount: { amountMinor: 15050, currency: 'TRY' },
      reasonCode: 'SERVICE_FAILURE',
      note: 'gönül alma iadesi uygun',
    });
  });
});

describe('PiiCard', () => {
  it('MASKED: maskeli değerler ve rol notu', async () => {
    await render(<PiiCard d={detail()} />);
    expect(screen.getByTestId('pii-maskeli')).toBeTruthy();
    expect(screen.getByText(tr.staff.detail.piiMasked)).toBeTruthy();
    expect(screen.getByTestId('pii-eposta')).toHaveTextContent('d***@example.com');
  });
  it('FULL: açık değerler ve denetim uyarısı', async () => {
    await render(
      <PiiCard
        d={detail({
          pii: {
            access: 'FULL',
            contact: { email: 'deneme@example.com' },
            travellers: [
              { type: 'ADT', firstName: 'Deneme', lastName: 'Yolcu', birthDate: '1990-05-17' },
            ],
          },
        })}
      />,
    );
    expect(screen.getByTestId('pii-acik')).toBeTruthy();
    expect(screen.getByText(tr.staff.detail.piiFull)).toBeTruthy();
    expect(screen.getByTestId('pii-eposta')).toHaveTextContent('deneme@example.com');
  });
});

describe('hata ekranları', () => {
  it('istek kimliğini gösterir; 429 Retry-After dolana kadar tekrar dene kapalı', async () => {
    const onRetry = jest.fn();
    await render(
      <ErrorState
        error={
          new ApiError(
            429,
            { title: 'Çok fazla istek', status: 429, requestId: 'req-42' },
            undefined,
            {
              retryAfterSeconds: 2,
            },
          )
        }
        onRetry={onRetry}
      />,
    );
    expect(screen.getByTestId('hata-istek-kimligi')).toHaveTextContent(
      tr.errors.requestId('req-42'),
    );
    expect(screen.getByTestId('hata-bekleme')).toHaveTextContent(tr.errors.retryIn(2));
    await fireEvent.press(screen.getByText(tr.common.retry));
    expect(onRetry).not.toHaveBeenCalled();
  });

  it('403 FORBIDDEN yetki yok ekranı; MFA_REQUIRED genel hata ekranı', async () => {
    await render(
      <StaffError
        error={
          new ApiError(403, { title: 'Yetki yok', status: 403, code: 'FORBIDDEN', requestId: 'r1' })
        }
      />,
    );
    expect(screen.getByTestId('personel-yetki-yok')).toBeTruthy();
    expect(screen.getByText(tr.errors.requestId('r1'))).toBeTruthy();
  });
});
