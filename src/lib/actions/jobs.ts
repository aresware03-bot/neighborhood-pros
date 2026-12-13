"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { auditLog } from "@/lib/auth/audit";

const createJobSchema = z.object({
  customerId: z.string().uuid(),
  title: z.string().trim().min(2).max(120),
  scope: z.string().trim().max(1000).optional().or(z.literal("")),
  serviceAddress: z.string().trim().min(5).max(200),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  startWindow: z.string().trim().max(40).optional().or(z.literal("")),
  approvedPriceCents: z.coerce.number().int().min(0).max(10_000_000).optional(),
  customerInstructions: z.string().trim().max(500).optional().or(z.literal("")),
  internalInstructions: z.string().trim().max(500).optional().or(z.literal("")),
});

export async function createJob(
  _prev: { error?: string; ok?: boolean; jobId?: string },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean; jobId?: string }> {
  let actor;
  try {
    actor = await requirePermission("jobs.write");
  } catch {
    return { error: "Permission denied." };
  }
  const parsed = createJobSchema.safeParse({
    customerId: formData.get("customerId"),
    title: formData.get("title"),
    scope: formData.get("scope") ?? "",
    serviceAddress: formData.get("serviceAddress"),
    scheduledDate: formData.get("scheduledDate") ?? "",
    startWindow: formData.get("startWindow") ?? "",
    approvedPriceCents: formData.get("approvedPrice")
      ? Math.round(parseFloat(String(formData.get("approvedPrice"))) * 100)
      : undefined,
    customerInstructions: formData.get("customerInstructions") ?? "",
    internalInstructions: formData.get("internalInstructions") ?? "",
  });
  if (!parsed.success) return { error: "Check the job details." };
  const d = parsed.data;

  const [cust] = await sql`SELECT id, service_address FROM customers WHERE id = ${d.customerId}`;
  if (!cust) return { error: "Customer not found." };

  const [job] = await sql`INSERT INTO jobs
    (customer_id, title, scope, service_address, scheduled_date, start_window,
     approved_price_cents, customer_instructions, internal_instructions,
     status, created_by)
    VALUES (${d.customerId}, ${d.title}, ${d.scope || null}, ${d.serviceAddress},
            ${d.scheduledDate || null}, ${d.startWindow || null},
            ${d.approvedPriceCents ?? null}, ${d.customerInstructions || null},
            ${d.internalInstructions || null}, 'Draft', ${actor.accountId})
    RETURNING id`;

  await auditLog({ actorType: "founder", actorId: actor.accountId,
    action: "job.created", entityType: "job", entityId: job.id,
    details: { title: d.title } });
  revalidatePath("/admin/jobs");
  return { ok: true, jobId: job.id };
}

const assignSchema = z.object({
  jobId: z.string().uuid(),
  employeeIds: z.array(z.string().uuid()).min(1).max(10),
});

export async function assignJob(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("jobs.assign");
  } catch {
    return { error: "Permission denied." };
  }
  const parsed = assignSchema.safeParse({
    jobId: formData.get("jobId"),
    employeeIds: formData.getAll("employeeIds").map(String),
  });
  if (!parsed.success) return { error: "Select at least one team member." };
  const d = parsed.data;

  await sql.begin(async (tx) => {
    for (const empId of d.employeeIds) {
      const [emp] = await tx`SELECT id FROM employees WHERE id = ${empId} AND status = 'active'`;
      if (!emp) throw new Error("Employee not found or inactive");
      await tx`INSERT INTO job_assignments (job_id, employee_id, assigned_by)
        VALUES (${d.jobId}, ${empId}, ${actor.accountId})
        ON CONFLICT (job_id, employee_id) DO NOTHING`;
      // notify member (find member account)
      const [ma] = await tx`SELECT member_account_id FROM employees WHERE id = ${empId}`;
      if (ma?.member_account_id) {
        await tx`INSERT INTO notifications (recipient_type, recipient_id, kind, title, body, link_path)
          VALUES ('member', ${ma.member_account_id}, 'job_assigned',
                  'New job assigned', 'You have a new assignment. Check My Jobs.', '/portal/my-jobs')`;
      }
    }
    const [job] = await tx`UPDATE jobs SET status = 'Assigned' WHERE id = ${d.jobId} AND status = 'Draft' RETURNING status`;
    await tx`INSERT INTO job_status_history (job_id, old_status, new_status, changed_by_founder)
      VALUES (${d.jobId}, 'Draft', 'Assigned', ${actor.accountId})`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
      VALUES ('founder', ${actor.accountId}, 'job.assigned', 'job', ${d.jobId},
              ${tx.json({ employees: d.employeeIds })})`;
  });

  revalidatePath("/admin/jobs");
  return { ok: true };
}

const priceChangeSchema = z.object({
  jobId: z.string().uuid(),
  newPriceCents: z.coerce.number().int().min(0).max(10_000_000),
  reason: z.string().trim().min(3).max(300),
});

/** Price/scope changes require explicit reason + audit; customer approval
 *  is captured outside the system per business rules. */
export async function changeJobPrice(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("jobs.write");
  } catch {
    return { error: "Permission denied." };
  }
  const parsed = priceChangeSchema.safeParse({
    jobId: formData.get("jobId"),
    newPriceCents: Math.round(parseFloat(String(formData.get("newPrice"))) * 100),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return { error: "Provide the new price and a reason." };
  const d = parsed.data;

  const [job] = await sql`SELECT approved_price_cents FROM jobs WHERE id = ${d.jobId}`;
  if (!job) return { error: "Job not found." };

  await sql`UPDATE jobs SET approved_price_cents = ${d.newPriceCents} WHERE id = ${d.jobId}`;
  await auditLog({ actorType: "founder", actorId: actor.accountId,
    action: "job.price_changed", entityType: "job", entityId: d.jobId,
    details: { from: job.approved_price_cents, to: d.newPriceCents, reason: d.reason } });
  revalidatePath("/admin/jobs");
  return { ok: true };
}

/** Cancel/delete requires confirmation in UI; soft state change + audit here. */
export async function cancelJob(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("jobs.write");
  } catch {
    return { error: "Permission denied." };
  }
  const jobId = z.string().uuid().safeParse(formData.get("jobId"));
  if (!jobId.success) return { error: "Invalid job." };
  const [job] = await sql`SELECT status FROM jobs WHERE id = ${jobId.data}`;
  if (!job) return { error: "Job not found." };
  if (["Completed", "Cancelled"].includes(job.status)) {
    return { error: "Job cannot be cancelled from its current status." };
  }
  await sql`UPDATE jobs SET status = 'Cancelled' WHERE id = ${jobId.data}`;
  await sql`INSERT INTO job_status_history (job_id, old_status, new_status, changed_by_founder, note)
    VALUES (${jobId.data}, ${job.status}, 'Cancelled', ${actor.accountId}, 'Cancelled by admin')`;
  await auditLog({ actorType: "founder", actorId: actor.accountId,
    action: "job.cancelled", entityType: "job", entityId: jobId.data,
    details: { from: job.status } });
  revalidatePath("/admin/jobs");
  return { ok: true };
}
