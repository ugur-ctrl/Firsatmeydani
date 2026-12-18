/**
 * Fırsat puanı (02_MIMARI_VE_ALGORITMALAR.md, taslak parametreler; üretimde kalibre edilir).
 *
 * reference = son 30 günün uygun (available) fiyat gözlemlerinin medyanı
 *             (aynı comparableKey = aynı koşullar, aynı para birimi; ≥10 gözlem ve ≥5 farklı gün)
 * discount  = max(0, (reference - current) / reference)
 * score     = 100 · (0.55·min(discount/0.40, 1) + 0.20·availabilityConfidence
 *                    + 0.15·priceFreshness + 0.10·policyQuality)
 * Etiket    : discount ≥ 0.10 ∧ score ≥ 65 ∧ fiyat son 15 dk içinde teyitli ∧ envanter mevcut
 *             ∧ referans kanıtı mevcut.
 * Referans yoksa sonuç "güncel teklif"tir; hiçbir koşulda uydurma eski fiyat üretilmez.
 */
import { localDate, TR_TZ } from '../../common/time';
import type { Refundability } from '../provider-adapters/adapter.types';

export const DEAL_PARAMS = {
  windowDays: 30,
  minObservations: 10,
  minDistinctDays: 5,
  /** discount eşiği, baz puan (1000 bps = %10). Tamsayı karşılaştırma ile float hatası önlenir. */
  minDiscountBps: 1000,
  minScore: 65,
  verifyWindowMs: 15 * 60_000,
  discountCap: 0.4,
  weights: { discount: 0.55, availability: 0.2, freshness: 0.15, policy: 0.1 },
} as const;

export interface Observation {
  priceMinor: number;
  currency: string;
  observedAt: Date;
  available: boolean;
}

export interface ReferenceEvidence {
  method: 'MEDIAN_30D';
  source: 'INTERNAL_PRICE_OBSERVATIONS';
  priceMinor: number;
  currency: string;
  observationCount: number;
  distinctDays: number;
  windowStart: Date;
  windowEnd: Date;
  firstObservedAt: Date;
  lastObservedAt: Date;
}

export type ReferenceResult =
  | { kind: 'reference'; evidence: ReferenceEvidence }
  | {
      kind: 'insufficient';
      reason: 'TOO_FEW_OBSERVATIONS' | 'TOO_FEW_DISTINCT_DAYS';
      observationCount: number;
      distinctDays: number;
    };

/** Tamsayı medyan; çift sayıda gözlemde iki ortanın ortalaması (yarım-yukarı yuvarlama). */
export function medianMinor(values: number[]): number {
  if (!values.length) throw new RangeError('boş küme');
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

/**
 * Referans fiyat. `observations` aynı comparableKey'e ait olmalıdır; burada para birimi,
 * uygunluk ve 30 günlük pencere filtresi uygulanır. Şimdiki an ve sonrası dahil edilmez.
 */
export function computeReference(
  observations: Observation[],
  currency: string,
  now: Date,
): ReferenceResult {
  const windowStart = new Date(now.getTime() - DEAL_PARAMS.windowDays * 86_400_000);
  const usable = observations.filter(
    (o) =>
      o.available && o.currency === currency && o.observedAt >= windowStart && o.observedAt < now,
  );
  const days = new Set(usable.map((o) => localDate(o.observedAt, TR_TZ)));
  if (usable.length < DEAL_PARAMS.minObservations) {
    return {
      kind: 'insufficient',
      reason: 'TOO_FEW_OBSERVATIONS',
      observationCount: usable.length,
      distinctDays: days.size,
    };
  }
  if (days.size < DEAL_PARAMS.minDistinctDays) {
    return {
      kind: 'insufficient',
      reason: 'TOO_FEW_DISTINCT_DAYS',
      observationCount: usable.length,
      distinctDays: days.size,
    };
  }
  const times = usable.map((o) => o.observedAt.getTime());
  return {
    kind: 'reference',
    evidence: {
      method: 'MEDIAN_30D',
      source: 'INTERNAL_PRICE_OBSERVATIONS',
      priceMinor: medianMinor(usable.map((o) => o.priceMinor)),
      currency,
      observationCount: usable.length,
      distinctDays: days.size,
      windowStart,
      windowEnd: now,
      firstObservedAt: new Date(Math.min(...times)),
      lastObservedAt: new Date(Math.max(...times)),
    },
  };
}

/** İndirim, baz puan (tamsayı, aşağı yuvarlanır → eşik asla yapay olarak aşılmaz). */
export function discountBps(referenceMinor: number, currentMinor: number): number {
  if (referenceMinor <= 0 || currentMinor >= referenceMinor) return 0;
  return Math.floor(((referenceMinor - currentMinor) * 10_000) / referenceMinor);
}

export function availabilityConfidence(inventory: number | null): number {
  if (inventory === null) return 0.5;
  if (inventory <= 0) return 0;
  if (inventory <= 2) return 0.6;
  if (inventory <= 4) return 0.8;
  return 1;
}

/** ≤5 dk: 1; 5–15 dk: 1→0,5; 15–60 dk: 0,5→0; sonrası 0. */
export function priceFreshness(verifiedAt: Date, now: Date): number {
  const min = Math.max(0, now.getTime() - verifiedAt.getTime()) / 60_000;
  if (min <= 5) return 1;
  if (min <= 15) return 1 - ((min - 5) / 10) * 0.5;
  if (min <= 60) return 0.5 - ((min - 15) / 45) * 0.5;
  return 0;
}

export function policyQuality(r: Refundability): number {
  return r === 'REFUNDABLE' ? 1 : r === 'PARTIALLY_REFUNDABLE' ? 0.6 : 0.2;
}

export function computeScore(input: {
  discountBps: number;
  inventory: number | null;
  verifiedAt: Date;
  refundability: Refundability;
  now: Date;
}): number {
  const w = DEAL_PARAMS.weights;
  const d = Math.min(input.discountBps / 10_000 / DEAL_PARAMS.discountCap, 1);
  const raw =
    w.discount * d +
    w.availability * availabilityConfidence(input.inventory) +
    w.freshness * priceFreshness(input.verifiedAt, input.now) +
    w.policy * policyQuality(input.refundability);
  return Math.round(raw * 10_000) / 100;
}

export interface DealCriteria {
  discountAtLeast10Percent: boolean;
  scoreAtLeast65: boolean;
  verifiedWithin15Minutes: boolean;
  inventoryAvailable: boolean;
  referenceEvidence: boolean;
}

export type DealEvaluation =
  | {
      status: 'CURRENT_OFFER';
      verifiedDeal: false;
      reference: null;
      reason: 'NO_REFERENCE';
      insufficient: Extract<ReferenceResult, { kind: 'insufficient' }>;
    }
  | {
      status: 'VERIFIED_DEAL' | 'CURRENT_OFFER';
      verifiedDeal: boolean;
      reference: ReferenceEvidence;
      discountBps: number;
      score: number;
      criteria: DealCriteria;
    };

export function evaluateDeal(input: {
  currentMinor: number;
  currency: string;
  inventory: number | null;
  verifiedAt: Date;
  refundability: Refundability;
  observations: Observation[];
  now: Date;
}): DealEvaluation {
  const ref = computeReference(input.observations, input.currency, input.now);
  if (ref.kind === 'insufficient') {
    return {
      status: 'CURRENT_OFFER',
      verifiedDeal: false,
      reference: null,
      reason: 'NO_REFERENCE',
      insufficient: ref,
    };
  }
  const bps = discountBps(ref.evidence.priceMinor, input.currentMinor);
  const score = computeScore({
    discountBps: bps,
    inventory: input.inventory,
    verifiedAt: input.verifiedAt,
    refundability: input.refundability,
    now: input.now,
  });
  const age = input.now.getTime() - input.verifiedAt.getTime();
  const criteria: DealCriteria = {
    discountAtLeast10Percent: bps >= DEAL_PARAMS.minDiscountBps,
    scoreAtLeast65: score >= DEAL_PARAMS.minScore,
    verifiedWithin15Minutes: age >= 0 && age <= DEAL_PARAMS.verifyWindowMs,
    // Envanter bilinmiyorsa (null) mevcut sayılmaz: etiket için kanıt gerekir.
    inventoryAvailable: input.inventory !== null && input.inventory > 0,
    referenceEvidence: true,
  };
  const verifiedDeal = Object.values(criteria).every(Boolean);
  return {
    status: verifiedDeal ? 'VERIFIED_DEAL' : 'CURRENT_OFFER',
    verifiedDeal,
    reference: ref.evidence,
    discountBps: bps,
    score,
    criteria,
  };
}
