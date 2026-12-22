import { parseBookingApiMode, parseCatalogMode } from './env';

describe('EXPO_PUBLIC_BOOKING_API', () => {
  it('varsayılan mock', () => {
    expect(parseBookingApiMode(undefined)).toBe('mock');
    expect(parseBookingApiMode('')).toBe('mock');
  });
  it('live tek ayarla seçilir', () => {
    expect(parseBookingApiMode('live')).toBe('live');
  });
  it('bilinmeyen değer reddedilir', () => {
    expect(() => parseBookingApiMode('prod')).toThrow(/mock.*live/);
  });
});

describe('EXPO_PUBLIC_CATALOG_API', () => {
  it('varsayılan api; mock yalnız cihaz içi rezervasyonla', () => {
    expect(parseCatalogMode(undefined, 'live')).toBe('api');
    expect(parseCatalogMode('mock', 'mock')).toBe('mock');
    expect(() => parseCatalogMode('mock', 'live')).toThrow(/BOOKING_API=mock/);
    expect(() => parseCatalogMode('gercek', 'mock')).toThrow(/mock.*api/);
  });
});
