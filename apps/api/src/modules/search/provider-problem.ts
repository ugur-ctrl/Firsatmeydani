import { ProblemException } from '../../common/problem';
import { ProviderError } from '../provider-adapters/provider-error';

/** Sağlayıcı hatasını RFC 9457 problemine çevirir (iç ayrıntı sızdırmadan). */
export function providerProblem(err: unknown): ProblemException {
  const code = err instanceof ProviderError ? err.code : 'UNAVAILABLE';
  switch (code) {
    case 'TIMEOUT':
    case 'ABORTED':
      return new ProblemException(
        504,
        'PROVIDER_TIMEOUT',
        'Sağlayıcı zamanında yanıt vermedi',
        'Lütfen biraz sonra tekrar deneyin.',
      );
    case 'CIRCUIT_OPEN':
      return new ProblemException(
        503,
        'PROVIDER_CIRCUIT_OPEN',
        'Sağlayıcı geçici olarak devre dışı',
        'Art arda hatalar nedeniyle sağlayıcıya çağrılar kısa süreliğine durduruldu.',
      );
    case 'RATE_LIMITED':
      return new ProblemException(
        503,
        'PROVIDER_RATE_LIMITED',
        'Sağlayıcı istek sınırına ulaşıldı',
        'Lütfen biraz sonra tekrar deneyin.',
      );
    case 'NOT_FOUND':
      return new ProblemException(
        410,
        'OFFER_NO_LONGER_AVAILABLE',
        'Teklif artık sağlayıcıda bulunmuyor',
      );
    default:
      return new ProblemException(
        502,
        'PROVIDER_UNAVAILABLE',
        'Sağlayıcıya ulaşılamadı',
        'Lütfen biraz sonra tekrar deneyin.',
      );
  }
}
