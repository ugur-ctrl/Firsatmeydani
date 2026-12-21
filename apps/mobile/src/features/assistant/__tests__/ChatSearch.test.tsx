import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '@/i18n/tr';
import { ChatSearch } from '../ChatSearch';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaView: 'SafeAreaView',
}));

const NOW = new Date('2026-12-21T10:00:00Z');
let client: QueryClient;

beforeEach(async () => {
  mockPush.mockClear();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <ChatSearch now={NOW} />
    </QueryClientProvider>,
  );
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
});
afterEach(() => client.clear());

const write = async (text: string) => {
  await fireEvent.changeText(screen.getByTestId('sohbet-girdi'), text);
  await fireEvent.press(screen.getByTestId('sohbet-gonder'));
};

describe('ChatSearch', () => {
  it('yazılı cümle → özet → Ara, sonuç ekranını açar', async () => {
    expect(screen.getByText(tr.assistant.ask.destination)).toBeTruthy();
    await write('İstanbul’dan İzmir’e 15 Ocak’ta 2 yetişkin ekonomi tek yön');
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('sohbet-ara'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/ucus/sonuclar',
      params: expect.objectContaining({ origin: 'IST', destination: 'ADB', date: '2027-01-15' }),
    });
  });

  it('hazır yanıtlar ve takvim', async () => {
    await fireEvent.press(screen.getByText('Antalya'));
    await fireEvent.press(screen.getByText('Otel'));
    await fireEvent.press(screen.getByTestId('takvim-ac'));
    await fireEvent.press(screen.getByTestId('gun-2026-12-28'));
    expect(screen.getByText(tr.assistant.ask.nightsHotel)).toBeTruthy();
    expect(screen.queryByTestId('gun-2026-12-28')).toBeNull();
  });

  it('gidiş-dönüşte otomatik geçiş yok; her arama ayrı düğme', async () => {
    await write('İstanbul’dan İzmir’e 15 - 18 Ocak 2 yetişkin ekonomi');
    await fireEvent.press(screen.getByTestId('sohbet-ara'));
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('sonuc-ac-1'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/ucus/sonuclar',
      params: expect.objectContaining({ origin: 'ADB', destination: 'IST', date: '2027-01-18' }),
    });
  });
});
