import { newId } from '../../common/ids';
import type { Repo } from '../store/store';
import type { AuditEventRow } from '../store/store.types';
import type { Actor } from '../booking/state-machine';

/** Denetim kaydı yazar (çağıranın transaction'ı içinde). Veri alanına PII konmaz. */
export async function writeAudit(
  r: Repo,
  at: Date,
  actor: Actor,
  action: string,
  entity: { type: string; id: string },
  data: Record<string, unknown> | null = null,
): Promise<void> {
  const row: AuditEventRow = {
    id: newId('ae'),
    at,
    actorType: actor.type,
    actorId: actor.id,
    action,
    entityType: entity.type,
    entityId: entity.id,
    data,
  };
  await r.insertAudit(row);
}
