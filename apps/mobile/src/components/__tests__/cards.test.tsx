import { fireEvent, render, screen } from '@testing-library/react-native';
import { hotelGroup, room } from '@/test/fixtures';
import { HotelCard } from '../cards';

describe('HotelCard', () => {
  it('otel adına dokununca en uygun odanın ayrıntısı açılır', async () => {
    const group = hotelGroup(4, [room(), room()]);
    const open = jest.fn();
    await render(<HotelCard group={group} onPressOffer={open} firstRoomOnly />);
    await fireEvent.press(screen.getByTestId(`otel-${group.hotel.id}`));
    expect(open).toHaveBeenCalledWith(group.offers[0]);
  });
});
