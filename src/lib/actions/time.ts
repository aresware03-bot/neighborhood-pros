"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { auditLog } from "@/lib/auth/audit";

const decisionSchema = z.object({
  entryId: z.string().uuid(),
  decision: z.enum(["approve", "reject"]),
});

export async function approveTimeEntry(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("timerecords.approve");
  } catch {
    return { error: "Permission denied." };
  }
  const parsed = decisionSchema.safeParse({
    entryId: formData.get("entryId"),
    decision: formData.get("decision"),
  });
  if (!parsed.success) return { error: "Invalid input." };
  const d = parsed.data;

  const [entry] = await sql`SELECT employee_id, status, clock_out FROM time_entries
    WHERE id = ${d.entryId}`;
  if (!entry) return { error: "Entry not found." };
  if (!entry.clock_out) return { error: "Entry has no clock-out yet." };

  const newStatus = d.decision === "approve" ? "approved" : "rejected";
  await sql.begin(async (tx) => {
    await tx`UPDATE time_entries SET status = ${newStatus},
      approved_by = ${actor.accountId}, approved_at = now()
      WHERE id = ${d.entryId}`;
    await tx`INSERT INTO time_entry_audit
      (time_entry_id, changed_by_founder, change_kind, old_values, new_values)
      VALUES (${d.entryId}, ${actor.accountId}, ${newStatus},
              ${tx.json({ status: entry.status })},
              ${tx.json({ status: newStatus })})`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
      VALUES ('founder', ${actor.accountId}, ${'time_entry.' + newStatus},
              'time_entry', ${d.entryId}, ${tx.json({ employee: entry.employee_id })})`;
  });

  revalidatePath("/admin/time-records");
  return { ok: true };
}
