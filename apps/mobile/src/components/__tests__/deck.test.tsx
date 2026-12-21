import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { tr } from '@/i18n/tr';
import { favorites, type Favorite } from '@/state/storage';
import { tl } from '@/test/fixtures';
import { ResultDeck, useDeck } from '../ResultDeck';

// Animasyon yerine doğrudan karar (azaltılmış hareket yolu)
jest.mock('@/lib/useReducedMotion', () => ({ useReducedMotion: () => true }));

const toFavorite = (id: string): Favorite => ({
  offerId: id,
  productType: 'FLIGHT',
  title: id,
  subtitle: '',
  totalAtSave: tl(100),
  savedAt: '2026-12-21T10:00:00Z',
});
const onOpen = jest.fn();

function Harness() {
  const deck = useDeck();
  return (
    <ResultDeck
      deck={deck}
      items={['a', 'b', 'c']}
      keyOf={(i) => i}
      toFavorite={toFavorite}
      onOpen={onOpen}
      renderCard={(i, open) => (
        <Pressable onPress={open} testID={`ic-${i}`}>
          <Text>{i}</Text>
        </Pressable>
      )}
    />
  );
}

let client: QueryClient;
const mount = async () => {
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>,
  );
  await settle();
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const saved = async () => (await favorites.list()).map((f) => f.offerId);

beforeEach(async () => {
  onOpen.mockClear();
  for (const id of await saved()) await favorites.remove(id);
});
afterEach(() => client.clear());

describe('ResultDeck', () => {
  it('beğen favoriye ekler, geç eklemez, sonunda yalnız beğenilenler kalır', async () => {
    await mount();
    expect(screen.getByTestId('kart-sirasi')).toHaveTextContent(tr.deck.progress(1, 3));
    await fireEvent.press(screen.getByTestId('kart-begen'));
    await waitFor(async () => expect(await saved()).toEqual(['a']));
    await fireEvent.press(screen.getByTestId('kart-gec'));
    await fireEvent.press(screen.getByTestId('kart-gec'));
    expect(screen.getByText(tr.deck.doneTitle(1))).toBeTruthy();
    expect(screen.getByTestId('ic-a')).toBeTruthy();
    expect(screen.queryByTestId('ic-b')).toBeNull();
    expect(await saved()).toEqual(['a']);
  });

  it('geri al kartı ve eklediği favoriyi geri alır', async () => {
    await mount();
    await fireEvent.press(screen.getByTestId('kart-begen'));
    await waitFor(async () => expect(await saved()).toEqual(['a']));
    await fireEvent.press(screen.getByTestId('kart-geri-al'));
    await waitFor(async () => expect(await saved()).toEqual([]));
    expect(screen.getByTestId('ic-a')).toBeTruthy();
  });

  it('önceden favori olan beğenilince silinmez, geri alınca da kalır', async () => {
    await favorites.toggle(toFavorite('a'));
    await mount();
    await fireEvent.press(screen.getByTestId('kart-begen'));
    await fireEvent.press(screen.getByTestId('kart-geri-al'));
    expect(await saved()).toEqual(['a']);
  });

  it('art arda hızlı beğenide hiçbir favori kaybolmaz', async () => {
    await Promise.all(['a', 'b', 'c'].map((id) => favorites.add(toFavorite(id))));
    expect((await saved()).sort()).toEqual(['a', 'b', 'c']);
  });

  it('karta dokunmak ayrıntıyı açar; hiçbiri beğenilmezse baştan bakılabilir', async () => {
    await mount();
    await fireEvent.press(screen.getByTestId('ic-a'));
    expect(onOpen).toHaveBeenCalledWith('a');
    for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByTestId('kart-gec'));
    await fireEvent.press(screen.getByText(tr.deck.again));
    expect(screen.getByTestId('ic-a')).toBeTruthy();
  });
});
