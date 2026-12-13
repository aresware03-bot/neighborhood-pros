"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requirePermission, PermissionError } from "@/lib/auth/rbac";
import { auditLog } from "@/lib/auth/audit";

/**
 * Estimate management actions. Every action:
 *  - re-verifies permission server-side (requirePermission)
 *  - validates via Zod with explicit field whitelists (no spreads)
 *  - writes an audit entry
 */

const updateStatusSchema = z.object({
  requestId: z.string().uuid(),
  status: z.enum(["New","Contacted","Needs More Information","Estimate Sent",
    "Approved","Declined","Converted to Job","Closed"]),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export async function updateEstimateStatus(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("estimates.write");
  } catch {
    return { error: "You do not have permission to manage estimates." };
  }

  const parsed = updateStatusSchema.safeParse({
    requestId: formData.get("requestId"),
    status: formData.get("status"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { error: "Invalid input." };
  const d = parsed.data;

  const [current] = await sql`SELECT status FROM estimate_requests WHERE id = ${d.requestId}`;
  if (!current) return { error: "Request not found." };

  await sql.begin(async (tx) => {
    await tx`UPDATE estimate_requests SET status = ${d.status} WHERE id = ${d.requestId}`;
    await tx`INSERT INTO estimate_status_history
      (estimate_request_id, old_status, new_status, changed_by, note)
      VALUES (${d.requestId}, ${current.status}, ${d.status}, ${actor.accountId},
              ${d.note || null})`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
      VALUES ('founder', ${actor.accountId}, 'estimate.status_changed',
              'estimate_request', ${d.requestId},
              ${tx.json({ from: current.status, to: d.status })})`;
  });

  revalidatePath("/admin/estimates");
  revalidatePath("/admin/dashboard");
  return { ok: true };
}

const estimateItemSchema = z.object({
  description: z.string().trim().min(1).max(200),
  quantity: z.coerce.number().positive().max(1000),
  unitPriceCents: z.coerce.number().int().min(0).max(10_000_000),
});

const createEstimateSchema = z.object({
  requestId: z.string().uuid(),
  items: z.array(estimateItemSchema).min(1).max(50),
});

export async function createEstimate(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("estimates.write");
  } catch {
    return { error: "Permission denied." };
  }

  // items arrive as parallel arrays from the form
  const descriptions = formData.getAll("itemDescription").map(String);
  const quantities = formData.getAll("itemQuantity").map(String);
  const prices = formData.getAll("itemPrice").map(String);

  const parsed = createEstimateSchema.safeParse({
    requestId: formData.get("requestId"),
    items: descriptions.map((desc, i) => ({
      description: desc,
      quantity: quantities[i],
      unitPriceCents: Math.round(parseFloat(prices[i] ?? "0") * 100),
    })),
  });
  if (!parsed.success) return { error: "Check the estimate line items." };
  const d = parsed.data;

  const [req] = await sql`SELECT customer_id, status FROM estimate_requests
    WHERE id = ${d.requestId}`;
  if (!req?.customer_id) {
    return { error: "Link this request to a customer before preparing an estimate." };
  }

  const total = d.items.reduce((sum, it) => sum + it.quantity * it.unitPriceCents, 0);

  await sql.begin(async (tx) => {
    const [est] = await tx`INSERT INTO estimates
      (estimate_request_id, customer_id, prepared_by, status, total_cents)
      VALUES (${d.requestId}, ${req.customer_id}, ${actor.accountId}, 'draft', ${total})
      RETURNING id`;
    for (const [i, item] of d.items.entries()) {
      await tx`INSERT INTO estimate_items
        (estimate_id, description, quantity, unit_price_cents, position)
        VALUES (${est.id}, ${item.description}, ${item.quantity},
                ${item.unitPriceCents}, ${i})`;
    }
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
      VALUES ('founder', ${actor.accountId}, 'estimate.created', 'estimate', ${est.id},
              ${tx.json({ total_cents: total, items: d.items.length })})`;
  });

  revalidatePath("/admin/estimates");
  return { ok: true };
}

export async function linkRequestToCustomer(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("estimates.write");
  } catch {
    return { error: "Permission denied." };
  }
  const schema = z.object({
    requestId: z.string().uuid(),
    customerName: z.string().trim().min(2).max(100),
    customerEmail: z.string().trim().email().max(120).optional().or(z.literal("")),
    customerPhone: z.string().trim().max(30).optional().or(z.literal("")),
    serviceAddress: z.string().trim().min(5).max(200),
  });
  const parsed = schema.safeParse({
    requestId: formData.get("requestId"),
    customerName: formData.get("customerName"),
    customerEmail: formData.get("customerEmail") ?? "",
    customerPhone: formData.get("customerPhone") ?? "",
    serviceAddress: formData.get("serviceAddress") ?? formData.get("serviceAddress") ?? "",
  });
  if (!parsed.success) return { error: "Check the customer details." };
  const d = parsed.data;
  if (!d.customerEmail && !d.customerPhone) {
    return { error: "Provide an email or phone for the customer." };
  }

  await sql.begin(async (tx) => {
    // find existing customer by email, else create (dedupe, no dupes)
    let customerId = "";
    if (d.customerEmail) {
      const [existing] = await tx`SELECT id FROM customers WHERE email = ${d.customerEmail}`;
      customerId = existing?.id ?? "";
    }
    if (!customerId) {
      const [created] = await tx`INSERT INTO customers
        (full_name, email, phone, service_address)
        VALUES (${d.customerName},
                ${d.customerEmail || null}, ${d.customerPhone || null},
                ${d.serviceAddress}) RETURNING id`;
      customerId = created.id;
    }
    await tx`UPDATE estimate_requests SET customer_id = ${customerId}
      WHERE id = ${d.requestId} AND customer_id IS NULL`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id)
      VALUES ('founder', ${actor.accountId}, 'estimate.linked_customer',
              'estimate_request', ${d.requestId})`;
  });
  revalidatePath("/admin/estimates");
  return { ok: true };
}

/** Convert an approved estimate into a job (Draft). Financial integrity:
 *  the estimate amount is NOT recorded as revenue — payment_records only. */
export async function convertEstimateToJob(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("jobs.write");
  } catch {
    return { error: "Permission denied." };
  }
  const schema = z.object({
    estimateId: z.string().uuid(),
    scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
    startWindow: z.string().trim().max(40).optional().or(z.literal("")),
  });
  const parsed = schema.safeParse({
    estimateId: formData.get("estimateId"),
    scheduledDate: formData.get("scheduledDate") ?? "",
    startWindow: formData.get("startWindow") ?? "",
  });
  if (!parsed.success) return { error: "Invalid input." };
  const d = parsed.data;

  const [est] = await sql`SELECT e.*, er.requested_service, c.service_address
    FROM estimates e
    JOIN estimate_requests er ON er.id = e.estimate_request_id
    JOIN customers c ON c.id = e.customer_id
    WHERE e.id = ${d.estimateId}`;
  if (!est) return { error: "Estimate not found." };
  if (est.status === "converted") return { error: "Already converted." };

  await sql.begin(async (tx) => {
    const [job] = await tx`INSERT INTO jobs
      (customer_id, estimate_id, title, scope, service_address, scheduled_date,
       start_window, approved_price_cents, status, created_by)
      VALUES (${est.customer_id}, ${est.id}, ${est.requested_service},
              ${est.requested_service}, ${est.service_address},
              ${d.scheduledDate || null}, ${d.startWindow || null},
              ${est.total_cents}, 'Draft', ${actor.accountId})
      RETURNING id`;
    await tx`UPDATE estimates SET status = 'converted' WHERE id = ${est.id}`;
    await tx`UPDATE estimate_requests SET status = 'Converted to Job'
      WHERE id = ${est.estimate_request_id}`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
      VALUES ('founder', ${actor.accountId}, 'estimate.converted_to_job', 'job', ${job.id},
              ${tx.json({ estimate_id: est.id, approved_cents: est.total_cents })})`;
  });

  revalidatePath("/admin/jobs");
  revalidatePath("/admin/estimates");
  return { ok: true };
}
