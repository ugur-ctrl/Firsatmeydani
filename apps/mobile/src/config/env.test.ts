import { parseBookingApiMode } from './env';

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
