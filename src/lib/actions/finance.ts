"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { auditLog } from "@/lib/auth/audit";

const paymentSchema = z.object({
  customerId: z.string().uuid(),
  amountCents: z.coerce.number().int().min(1).max(10_000_000),
  note: z.string().trim().max(200).optional().or(z.literal("")),
});

export async function recordPayment(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("finance.write");
  } catch {
    return { error: "You do not have permission to record payments." };
  }
  const parsed = paymentSchema.safeParse({
    customerId: formData.get("customerId"),
    amountCents: Math.round(parseFloat(String(formData.get("amount"))) * 100),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { error: "Invalid payment details." };
  const d = parsed.data;

  const [cust] = await sql`SELECT id FROM customers WHERE id = ${d.customerId}`;
  if (!cust) return { error: "Customer not found." };

  const [rec] = await sql`INSERT INTO payment_records
    (customer_id, amount_cents, method, provider_reference, recorded_by)
    VALUES (${d.customerId}, ${d.amountCents}, 'manual', ${d.note || null},
            ${actor.accountId})
    RETURNING id`;

  await auditLog({ actorType: "founder", actorId: actor.accountId,
    action: "payment.recorded", entityType: "payment_record", entityId: rec.id,
    details: { amount_cents: d.amountCents, customer: d.customerId } });
  revalidatePath("/admin/finance");
  return { ok: true };
}

const expenseSchema = z.object({
  categoryName: z.enum(["supplies", "equipment", "transport", "marketing", "other"]),
  description: z.string().trim().min(2).max(200),
  amountCents: z.coerce.number().int().min(1).max(10_000_000),
  spentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function recordExpense(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("finance.write");
  } catch {
    return { error: "Permission denied." };
  }
  const parsed = expenseSchema.safeParse({
    categoryName: formData.get("category"),
    description: formData.get("description"),
    amountCents: Math.round(parseFloat(String(formData.get("amount"))) * 100),
    spentOn: formData.get("spentOn"),
  });
  if (!parsed.success) return { error: "Invalid expense details." };
  const d = parsed.data;

  await sql.begin(async (tx) => {
    await tx`INSERT INTO financial_categories (name, kind)
      VALUES (${d.categoryName}, 'expense') ON CONFLICT (name) DO NOTHING`;
    const [cat] = await tx`SELECT id FROM financial_categories WHERE name = ${d.categoryName}`;
    const [rec] = await tx`INSERT INTO expenses
      (category_id, description, amount_cents, spent_on, recorded_by)
      VALUES (${cat.id}, ${d.description}, ${d.amountCents}, ${d.spentOn},
              ${actor.accountId}) RETURNING id`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
      VALUES ('founder', ${actor.accountId}, 'expense.recorded', 'expense', ${rec.id},
              ${tx.json({ amount_cents: d.amountCents, category: d.categoryName })})`;
  });
  revalidatePath("/admin/finance");
  return { ok: true };
}
