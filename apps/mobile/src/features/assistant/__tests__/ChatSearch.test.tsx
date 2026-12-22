import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { tr } from '@/i18n/tr';
import { KEYS, voiceConsent } from '@/state/storage';
import type { SpeechCallbacks } from '../speech';
import { ChatSearch } from '../ChatSearch';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));
const mockSpeech = {
  available: false,
  request: jest.fn(async () => true),
  listen: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
};
jest.mock('../speech', () => ({
  speechAvailable: () => mockSpeech.available,
  requestSystemPermission: () => mockSpeech.request(),
  listen: (cb: unknown) => {
    mockSpeech.listen(cb);
    return { stop: mockSpeech.stop, abort: mockSpeech.abort };
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaView: 'SafeAreaView',
}));

const NOW = new Date('2026-12-21T10:00:00Z');
let client: QueryClient;

const mount = async () => {
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <ChatSearch now={NOW} />
    </QueryClientProvider>,
  );
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
};
beforeEach(async () => {
  jest.clearAllMocks();
  mockSpeech.available = false;
  mockSpeech.request.mockResolvedValue(true);
  await voiceConsent.withdraw();
});
afterEach(() => client.clear());

const write = async (text: string) => {
  await fireEvent.changeText(screen.getByTestId('sohbet-girdi'), text);
  await fireEvent.press(screen.getByTestId('sohbet-gonder'));
};

describe('ChatSearch', () => {
  beforeEach(mount);

  it('ses tanıma yoksa mikrofon düğmesi gösterilmez', () => {
    expect(screen.queryByTestId('sohbet-mikrofon')).toBeNull();
  });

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

describe('sesle arama onayı', () => {
  const mic = () => fireEvent.press(screen.getByTestId('sohbet-mikrofon'));
  const speech = () => mockSpeech.listen.mock.calls.at(-1)![0] as SpeechCallbacks;
  beforeEach(async () => {
    mockSpeech.available = true;
  });

  it('onay verilmeden sistem izni istenmez ve dinleme başlamaz; ret yazmayı engellemez', async () => {
    await mount();
    await mic();
    expect(screen.getByTestId('ses-onayi')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ses-reddet'));
    expect(mockSpeech.request).not.toHaveBeenCalled();
    expect(mockSpeech.listen).not.toHaveBeenCalled();
    expect(await voiceConsent.get()).toBeNull();
    await write('Antalya');
    expect(screen.getByText(tr.assistant.ask.kind)).toBeTruthy();
    // Ret hatırlanıp zorla geçilmez: yeniden dokununca yine sorulur.
    await mic();
    expect(screen.getByTestId('ses-onayi')).toBeTruthy();
  });

  it('onay kaydedilir, söylenen metin gönderilir, sonraki kullanımda yeniden sorulmaz', async () => {
    await mount();
    await mic();
    await fireEvent.press(screen.getByTestId('ses-onayla'));
    await waitFor(() => expect(mockSpeech.listen).toHaveBeenCalledTimes(1));
    expect((await voiceConsent.get())?.acceptedAt).toBeTruthy();
    await act(async () => speech().onInterim('Antal'));
    expect(screen.getByTestId('sohbet-girdi').props.value).toBe('Antal');
    await act(async () => {
      speech().onFinal('Antalya');
      speech().onEnd();
    });
    expect(screen.getByText(tr.assistant.ask.kind)).toBeTruthy();
    await mic();
    expect(screen.queryByTestId('ses-onayi')).toBeNull();
    await waitFor(() => expect(mockSpeech.listen).toHaveBeenCalledTimes(2));
  });

  it('sistem izni reddedilirse dinlemez ve nedenini söyler', async () => {
    await voiceConsent.give();
    mockSpeech.request.mockResolvedValue(false);
    await mount();
    await mic();
    await waitFor(() => expect(screen.getByText(tr.voice.problem.denied)).toBeTruthy());
    expect(mockSpeech.listen).not.toHaveBeenCalled();
  });

  it('ekrandan çıkınca mikrofon bırakılır; izin yanıtı geç gelirse dinleme başlamaz', async () => {
    await voiceConsent.give();
    await mount();
    await mic();
    await waitFor(() => expect(mockSpeech.listen).toHaveBeenCalledTimes(1));
    await screen.unmount();
    expect(mockSpeech.abort).toHaveBeenCalled();

    let grant: (v: boolean) => void = () => undefined;
    mockSpeech.request.mockReturnValue(new Promise<boolean>((r) => (grant = r)));
    await mount();
    await mic();
    await screen.unmount();
    await act(async () => grant(true));
    expect(mockSpeech.listen).toHaveBeenCalledTimes(1);
  });

  it('geri çekilen veya eski sürüm onay geçersizdir', async () => {
    await voiceConsent.give();
    await voiceConsent.withdraw();
    expect(await voiceConsent.get()).toBeNull();
    await AsyncStorage.setItem(KEYS.voiceConsent, JSON.stringify({ version: 0, acceptedAt: 'x' }));
    expect(await voiceConsent.get()).toBeNull();
  });
});
