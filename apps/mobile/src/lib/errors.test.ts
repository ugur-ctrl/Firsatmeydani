import { ApiError } from '@firsatmeydani/api-client';
import { toUserError } from './errors';

describe('Türkçe hata mesajları', () => {
  it('problem+json errors[].message kullanılır', () => {
    const e = toUserError(
      new ApiError(422, {
        title: 'İstek doğrulanamadı',
        status: 422,
        code: 'VALIDATION_ERROR',
        errors: [{ path: 'departureDate', message: 'Kalkış tarihi bugünden önce olamaz.' }],
      }),
    );
    expect(e.title).toBe('İstek doğrulanamadı');
    expect(e.details).toEqual(['Kalkış tarihi bugünden önce olamaz.']);
  });
  it('ağ hatası Türkçe ve tekrar denenebilir', () => {
    const e = toUserError(new ApiError(0, null, 'Failed to fetch'));
    expect(e.title).toMatch(/Sunucuya ulaşılamadı/);
    expect(e.retryable).toBe(true);
  });
  it('başlıksız yanıtta durum koduna göre Türkçe yedek', () => {
    expect(toUserError(new ApiError(429, null)).title).toMatch(/Çok fazla istek/);
  });
});
