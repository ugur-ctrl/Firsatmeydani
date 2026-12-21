import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { tr } from '@/i18n/tr';
import { useFavorites } from '@/state/hooks';
import type { Favorite } from '@/state/storage';
import { spacing } from '@/theme/tokens';
import { EmptyState } from './states';
import { SwipeDeck, type Decision } from './SwipeDeck';
import { Row, T } from './ui';

export type ResultView = 'cards' | 'list';

interface DeckDecision extends Decision {
  /** Bu kaydırma favoriye eklediyse geri alınca çıkarılacak teklif */
  addedOfferId: string | null;
}

/** Kaydırma kararları; sonuç ekranında tutulur ki görünüm değişince sıfırlanmasın. */
export function useDeck() {
  return useState<DeckDecision[]>([]);
}

/** Uçuş ve otel sonuçlarının ortak kart destesi: beğenilen favorilere eklenir, geri alınabilir. */
export function ResultDeck<I>({
  deck: [decisions, setDecisions],
  items,
  keyOf,
  toFavorite,
  onOpen,
  renderCard,
}: {
  deck: ReturnType<typeof useDeck>;
  items: I[];
  keyOf: (item: I) => string;
  toFavorite: (item: I) => Favorite;
  onOpen: (item: I) => void;
  renderCard: (item: I, open: () => void) => ReactNode;
}) {
  const fav = useFavorites();
  return (
    <SwipeDeck
      items={items}
      keyOf={keyOf}
      decisions={decisions}
      onOpen={onOpen}
      renderCard={renderCard}
      onDecide={(item, liked) => {
        const f = toFavorite(item);
        // Önceden favori olan, geri alınca da favori kalır.
        const add = liked && !fav.isFavorite(f.offerId);
        if (add) fav.add(f);
        setDecisions((d) => [
          ...d,
          { key: keyOf(item), liked, addedOfferId: add ? f.offerId : null },
        ]);
      }}
      onUndo={() => {
        const last = decisions[decisions.length - 1];
        if (last?.addedOfferId) fav.remove(last.addedOfferId);
        setDecisions((d) => d.slice(0, -1));
      }}
      renderDone={(liked) =>
        liked.length ? (
          <>
            <T variant="title" accessibilityRole="header">
              {tr.deck.doneTitle(liked.length)}
            </T>
            <T>{tr.deck.doneHint}</T>
            <Row wrap style={{ gap: spacing.md, alignItems: 'stretch' }}>
              {liked.map((i) => (
                // Geniş ekranda yan yana, telefonda alt alta
                <View key={keyOf(i)} style={{ flexGrow: 1, flexBasis: 280, maxWidth: 480 }}>
                  {renderCard(i, () => onOpen(i))}
                </View>
              ))}
            </Row>
          </>
        ) : (
          <EmptyState
            title={tr.deck.noneTitle}
            message={tr.deck.noneHint}
            action={{ label: tr.deck.again, onPress: () => setDecisions([]) }}
          />
        )
      }
    />
  );
}
