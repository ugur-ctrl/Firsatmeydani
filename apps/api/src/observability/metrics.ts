import { metrics } from '@opentelemetry/api';

/**
 * Uygulama metrikleri. SDK başlatılmadıysa (OTLP uç noktası yok) sayaçlar no-op'tur.
 * Etiketlerde PII veya yüksek kardinaliteli kimlik (rezervasyon/kullanıcı kimliği) kullanılmaz.
 */
const meter = metrics.getMeter('firsatmeydani');

export const bookingTransitions = meter.createCounter('fm.booking.transitions', {
  description: 'Rezervasyon durum geçişleri',
});
export const outboxProcessed = meter.createCounter('fm.outbox.processed', {
  description: 'İşlenen outbox olayları (konu, sonuç)',
});
export const outboxDuration = meter.createHistogram('fm.outbox.duration', {
  description: 'Outbox olayı işleme süresi',
  unit: 'ms',
});
export const staffActions = meter.createCounter('fm.staff.actions', {
  description: 'Personel (backoffice) işlemleri',
});
export const webhookEvents = meter.createCounter('fm.webhook.events', {
  description: 'Ödeme webhook olayları (sonuç)',
});
export const reconciliationRuns = meter.createCounter('fm.reconciliation.runs', {
  description: 'Zamanlanmış mutabakat çalışmaları (sonuç: clean | mismatch)',
});
export const reconciliationMismatches = meter.createCounter('fm.reconciliation.mismatches', {
  description: 'Zamanlanmış mutabakatta bulunan uyuşmazlıklar (tür, önem)',
});
