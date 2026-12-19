import type { SearchMeta } from '@firsatmeydani/api-client';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { Notice, T } from './ui';

/** Aramanın şeffaflık notu: mock bildirimi, gizlenen eski teklifler, yanıt vermeyen sağlayıcılar. */
export function SearchMetaNotice({ meta }: { meta: SearchMeta }) {
  const failed = meta.providers.filter((p) => p.status !== 'OK' && p.status !== 'UNSUPPORTED');
  return (
    <>
      <T variant="small" color={colors.inkMuted}>
        {meta.notice}
        {meta.hiddenStaleCount > 0
          ? tr.results.staleHidden(Math.round(meta.offerMaxAgeSeconds / 60), meta.hiddenStaleCount)
          : ''}
      </T>
      {failed.length ? (
        <Notice tone="warning" testID="saglayici-uyari">
          <T variant="small" color={colors.warningText}>
            {tr.results.providersFailed(
              failed
                .map((p) => `${p.name} (${tr.results.providerStatus[p.status] ?? p.status})`)
                .join(', '),
            )}
          </T>
        </Notice>
      ) : null}
    </>
  );
}
