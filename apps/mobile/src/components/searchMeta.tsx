import type { SearchMeta } from '@firsatmeydani/api-client';
import { colors } from '@/theme/tokens';
import { Notice, T } from './ui';

const STATUS_TR: Record<string, string> = {
  TIMEOUT: 'zaman aşımı',
  CIRCUIT_OPEN: 'geçici olarak devre dışı',
  RATE_LIMITED: 'istek sınırı',
  ERROR: 'hata',
};

/** Aramanın şeffaflık notu: mock bildirimi, gizlenen eski teklifler, yanıt vermeyen sağlayıcılar. */
export function SearchMetaNotice({ meta }: { meta: SearchMeta }) {
  const failed = meta.providers.filter((p) => p.status !== 'OK' && p.status !== 'UNSUPPORTED');
  return (
    <>
      <T variant="small" color={colors.inkMuted}>
        {meta.notice}
        {meta.hiddenStaleCount > 0
          ? ` Fiyatı ${Math.round(meta.offerMaxAgeSeconds / 60)} dakikadan eski ${meta.hiddenStaleCount} teklif gösterilmedi.`
          : ''}
      </T>
      {failed.length ? (
        <Notice tone="warning" testID="saglayici-uyari">
          <T variant="small" color={colors.warningText}>
            Bazı sağlayıcılardan yanıt alınamadı:{' '}
            {failed.map((p) => `${p.name} (${STATUS_TR[p.status] ?? p.status})`).join(', ')}. Sonuçlar
            eksik olabilir.
          </T>
        </Notice>
      ) : null}
    </>
  );
}
