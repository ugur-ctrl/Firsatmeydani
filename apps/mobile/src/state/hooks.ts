import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  favorites,
  recentSearches,
  voiceConsent,
  type Favorite,
  type RecentSearch,
} from './storage';

export function useFavorites() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['favorites'], queryFn: favorites.list, staleTime: Infinity });
  const add = useMutation({
    mutationFn: (f: Favorite) => favorites.add(f),
    onSuccess: (list) => qc.setQueryData(['favorites'], list),
  });
  const toggle = useMutation({
    mutationFn: (f: Favorite) => favorites.toggle(f),
    onSuccess: (list) => qc.setQueryData(['favorites'], list),
  });
  const remove = useMutation({
    mutationFn: (offerId: string) => favorites.remove(offerId),
    onSuccess: (list) => qc.setQueryData(['favorites'], list),
  });
  const list = q.data ?? [];
  return {
    list,
    loading: q.isLoading,
    isFavorite: (offerId: string) => list.some((f) => f.offerId === offerId),
    add: (f: Favorite) => add.mutate(f),
    toggle: (f: Favorite) => toggle.mutate(f),
    remove: (offerId: string) => remove.mutate(offerId),
  };
}

export function useRecentSearches() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['recentSearches'],
    queryFn: recentSearches.list,
    staleTime: Infinity,
  });
  const add = useMutation({
    mutationFn: (s: RecentSearch) => recentSearches.add(s),
    onSuccess: (list) => qc.setQueryData(['recentSearches'], list),
  });
  const clear = useMutation({
    mutationFn: () => recentSearches.clear(),
    onSuccess: () => qc.setQueryData(['recentSearches'], []),
  });
  return {
    list: q.data ?? [],
    add: (s: RecentSearch) => add.mutate(s),
    clear: () => clear.mutate(),
  };
}

/** Sesle arama için açık onay (cihazda saklanır, Hesap ekranından geri çekilir). */
export function useVoiceConsent() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['voiceConsent'],
    queryFn: voiceConsent.get,
    staleTime: Infinity,
  });
  return {
    loading: q.isLoading,
    given: !!q.data,
    acceptedAt: q.data?.acceptedAt ?? null,
    give: async () => {
      qc.setQueryData(['voiceConsent'], await voiceConsent.give());
    },
    withdraw: async () => {
      await voiceConsent.withdraw();
      qc.setQueryData(['voiceConsent'], null);
    },
  };
}
