import { maskText } from '../../common/security/mask';
import type { Actor } from '../booking/state-machine';
import type { Principal } from '../identity/principal';

export function staffActor(p: Principal): Actor {
  return { type: 'STAFF', id: p.userId };
}

/** Personel notu: PII maskelenir (notlar audit'e ve backoffice ekranına yazılır, müşteriye gösterilmez). */
export function staffNote(text: string): string {
  return maskText(text.trim()).slice(0, 500);
}
