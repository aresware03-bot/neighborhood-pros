import { sql } from "@/lib/db";

/**
 * Audit logging for auth/session/password/permission events.
 * NEVER log passwords, hashes, tokens, or other secrets — callers pass
 * identifiers (account ids, event names), never credentials.
 */
export type AuditActorType = "founder" | "member" | "system";

export async function auditLog(opts: {
  actorType: AuditActorType;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  await sql`
    INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
    VALUES (${opts.actorType}, ${opts.actorId ?? null}, ${opts.action},
            ${opts.entityType}, ${opts.entityId ?? null},
            ${sql.json(opts.details ?? {})})`;
}
