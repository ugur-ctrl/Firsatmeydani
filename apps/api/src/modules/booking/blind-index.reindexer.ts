import type { PiiCipher } from '../../common/security/pii-cipher';
import type { Store } from '../store/store';
import type { BookingPii } from './booking.pii';

export interface ReindexOptions {
  /** Parti boyutu (varsayılan 500). Her parti ayrı, kısa bir transaction'dır. */
  batchSize?: number;
  /** En fazla bu kadar parti (deneme/kademeli çalıştırma için). Verilmezse iş bitene dek. */
  maxBatches?: number;
  /** Her partiden sonra çağrılır (ilerleme logu). */
  onBatch?: (p: ReindexProgress) => void;
}

export interface ReindexProgress {
  scanned: number;
  updated: number;
  failed: number;
  /** Son işlenen rezervasyon kimliği (yalnız ilerleme göstergesi; iş zaten kaldığı yerden devam eder). */
  lastId: string | null;
  done: boolean;
}

/**
 * PII anahtar rotasyonu sonrası iletişim e-postası kör indeksini güncel anahtarla yeniden hesaplar.
 *
 * - **Partili:** `batchSize` satır/parti, her parti kendi transaction'ında.
 * - **Kaldığı yerden devam:** yalnız `contact_email_hash_version` güncel sürüm olmayan satırlar seçilir;
 *   yarıda kesilen iş yeniden çalıştırıldığında işlenmiş satırlar zaten listeye girmez.
 * - **Idempotent:** aynı satır tekrar işlenirse aynı özet yazılır; rezervasyon sürümü (iyimser kilit)
 *   artırılmaz, eşzamanlı saga güncellemeleriyle çakışmaz.
 * - Çözülemeyen satır (anahtarlıkta olmayan eski sürüm) atlanır ve `failed` sayılır; bu durumda önceki
 *   anahtar anahtarlıktan çıkarılmamalıdır (bkz. docs/RUNBOOK_DAGITIM.md).
 */
export async function reindexContactEmailHashes(
  store: Store,
  pii: PiiCipher,
  opts: ReindexOptions = {},
): Promise<ReindexProgress> {
  const batchSize = opts.batchSize ?? 500;
  const progress: ReindexProgress = {
    scanned: 0,
    updated: 0,
    failed: 0,
    lastId: null,
    done: false,
  };
  // Çözülemeyen satırlar listeden düşmez; imleç yalnız onları atlamak için ilerler.
  let cursor: string | null = null;
  for (let batch = 0; opts.maxBatches === undefined || batch < opts.maxBatches; batch++) {
    const result = await store.tx(async (r) => {
      const rows = await r.listBookingsForReindex(pii.currentVersion, cursor, batchSize);
      let updated = 0;
      let failed = 0;
      for (const b of rows) {
        let email: string;
        try {
          email = pii.decryptJson<BookingPii>(b.piiCipher, `booking:${b.id}`).contact.email;
        } catch {
          failed++;
          continue;
        }
        await r.setContactEmailHash(b.id, pii.blindIndex(email), pii.currentVersion);
        updated++;
      }
      return { count: rows.length, updated, failed, lastId: rows.at(-1)?.id ?? null };
    });
    progress.scanned += result.count;
    progress.updated += result.updated;
    progress.failed += result.failed;
    if (result.lastId) progress.lastId = result.lastId;
    // Güncellenen satırlar sorgudan düşer; imleç yalnız atlanan (çözülemeyen) satırları geçmek için.
    if (result.failed > 0) cursor = result.lastId;
    progress.done = result.count < batchSize;
    opts.onBatch?.({ ...progress });
    if (progress.done) break;
  }
  return progress;
}
