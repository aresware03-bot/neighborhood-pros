"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { getMemberContext } from "@/lib/auth/member-guard";
import { auditLog } from "@/lib/auth/audit";
import { memberCanTransition } from "@/lib/jobs-shared";

/**
 * Member portal actions. Identity comes from the session ONLY.
 * Every mutation validates server-side; RLS double-checks row scope.
 */

async function memberOrNull() {
  try {
    return await getMemberContext();
  } catch {
    return null;
  }
}

const statusSchema = z.object({
  jobId: z.string().uuid(),
  newStatus: z.enum(["Accepted","On the Way","Arrived","In Progress","Completed",
    "Needs Assistance","Unable to Complete"]),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export async function updateJobStatus(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const m = await memberOrNull();
  if (!m) return { error: "Please sign in again." };

  const parsed = statusSchema.safeParse({
    jobId: formData.get("jobId"),
    newStatus: formData.get("newStatus"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { error: "Invalid status update." };
  const d = parsed.data;

  // Must be assigned to this job (RLS also enforces; explicit check gives clean error)
  const [assignment] = await sql`
    SELECT 1 FROM job_assignments WHERE job_id = ${d.jobId} AND employee_id = ${m.employeeId}`;
  if (!assignment) return { error: "You are not assigned to this job." };

  const [job] = await sql`SELECT status FROM jobs WHERE id = ${d.jobId}`;
  if (!job) return { error: "Job not found." };

  // Allowed transition guard (shared function; DB policy is second layer)
  if (!memberCanTransition(job.status, d.newStatus)) {
    return { error: `Cannot move a job from ${job.status} to ${d.newStatus}.` };
  }

  // Completion requires a note
  if (d.newStatus === "Completed" && !d.note) {
    return { error: "A completion note is required." };
  }

  await sql.begin(async (tx) => {
    await tx`UPDATE jobs SET status = ${d.newStatus},
      completion_notes = ${d.newStatus === "Completed" ? d.note : job.completion_notes ?? null}
      WHERE id = ${d.jobId}`;
    await tx`INSERT INTO job_status_history
      (job_id, old_status, new_status, changed_by_employee, note)
      VALUES (${d.jobId}, ${job.status}, ${d.newStatus}, ${m.employeeId}, ${d.note || null})`;
    // notify founders
    await tx`INSERT INTO notifications (recipient_type, recipient_id, kind, title, body)
      SELECT 'founder', fa.id, 'job_status', ${"Job update: " + d.newStatus},
             ${`${m.displayName}: ${job.status} → ${d.newStatus}`}
      FROM founder_accounts fa WHERE fa.is_active AND fa.role_id IN ('OWNER','CO_FOUNDER','ADMIN','OPERATIONS_MANAGER')`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
      VALUES ('member', ${m.accountId}, 'job.status_updated', 'job', ${d.jobId},
              ${tx.json({ from: job.status, to: d.newStatus })})`;
  });

  revalidatePath("/portal/my-jobs");
  revalidatePath("/portal/dashboard");
  return { ok: true };
}

const noteSchema = z.object({
  jobId: z.string().uuid(),
  note: z.string().trim().min(2).max(500),
});

export async function addJobNote(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const m = await memberOrNull();
  if (!m) return { error: "Please sign in again." };
  const parsed = noteSchema.safeParse({
    jobId: formData.get("jobId"),
    note: formData.get("note"),
  });
  if (!parsed.success) return { error: "Note must be 2–500 characters." };

  const [assignment] = await sql`
    SELECT 1 FROM job_assignments WHERE job_id = ${parsed.data.jobId}
    AND employee_id = ${m.employeeId}`;
  if (!assignment) return { error: "You are not assigned to this job." };

  await sql`INSERT INTO job_notes (job_id, author_employee, note, visibility)
    VALUES (${parsed.data.jobId}, ${m.employeeId}, ${parsed.data.note}, 'assigned_team')`;
  await auditLog({ actorType: "member", actorId: m.accountId,
    action: "job.note_added", entityType: "job", entityId: parsed.data.jobId });
  revalidatePath("/portal/my-jobs");
  return { ok: true };
}

// ---------- Time tracking ----------

const clockAction = z.enum(["in", "out"]);

export async function clock(
  _prev: { error?: string; ok?: boolean; message?: string },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean; message?: string }> {
  const m = await memberOrNull();
  if (!m) return { error: "Please sign in again." };
  const action = clockAction.safeParse(formData.get("action"));
  if (!action.success) return { error: "Invalid action." };

  if (action.data === "in") {
    // duplicate active clock-in guard (unique partial index is the hard stop)
    const [active] = await sql`SELECT id FROM time_entries
      WHERE employee_id = ${m.employeeId} AND clock_out IS NULL`;
    if (active) return { error: "You are already clocked in." };
    await sql`INSERT INTO time_entries (employee_id, worked_on, clock_in, status)
      VALUES (${m.employeeId}, CURRENT_DATE, now(), 'draft')`;
    await auditLog({ actorType: "member", actorId: m.accountId,
      action: "time.clock_in", entityType: "member", entityId: m.accountId });
    revalidatePath("/portal/time");
    return { ok: true, message: "Clocked in." };
  }

  // clock out: close the active entry
  const [active] = await sql`SELECT id, clock_in, break_minutes FROM time_entries
    WHERE employee_id = ${m.employeeId} AND clock_out IS NULL`;
  if (!active) return { error: "You are not clocked in." };
  if (new Date(active.clock_in).getTime() > Date.now()) {
    return { error: "Invalid clock entry." };
  }
  // default 15-min break if entry >= 2h (member can correct later)
  const minutes = (Date.now() - new Date(active.clock_in).getTime()) / 60000;
  const breakMinutes = minutes >= 120 ? 15 : 0;
  await sql.begin(async (tx) => {
    await tx`UPDATE time_entries SET clock_out = now(), break_minutes = ${breakMinutes},
      status = 'submitted' WHERE id = ${active.id}`;
    await tx`INSERT INTO time_entry_audit
      (time_entry_id, changed_by_employee, change_kind, new_values)
      VALUES (${active.id}, ${m.employeeId}, 'submitted',
              ${tx.json({ clock_out: new Date().toISOString(), break_minutes: breakMinutes })})`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id)
      VALUES ('member', ${m.accountId}, 'time.clock_out_submitted', 'time_entry', ${active.id})`;
  });
  revalidatePath("/portal/time");
  revalidatePath("/portal/dashboard");
  return { ok: true, message: "Clocked out — hours submitted for approval." };
}

const correctionSchema = z.object({
  entryId: z.string().uuid(),
  reason: z.string().trim().min(5).max(300),
  correctedBreak: z.coerce.number().int().min(0).max(240).optional(),
});

/** Members never edit submitted/approved values directly — they request a
 *  correction; managers approve. Originals preserved in time_entry_audit. */
export async function requestTimeCorrection(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const m = await memberOrNull();
  if (!m) return { error: "Please sign in again." };
  const parsed = correctionSchema.safeParse({
    entryId: formData.get("entryId"),
    reason: formData.get("reason"),
    correctedBreak: formData.get("correctedBreak")
      ? Number(formData.get("correctedBreak")) : undefined,
  });
  if (!parsed.success) return { error: "Describe the correction (5–300 characters)." };
  const d = parsed.data;

  const [entry] = await sql`SELECT id, status, break_minutes FROM time_entries
    WHERE id = ${d.entryId} AND employee_id = ${m.employeeId}`;
  if (!entry) return { error: "Entry not found." };
  if (["approved"].includes(entry.status)) {
    return { error: "Approved entries require a manager to review changes." };
  }

  await sql.begin(async (tx) => {
    await tx`UPDATE time_entries SET status = 'needs_correction',
      correction_note = ${d.reason} WHERE id = ${d.entryId}`;
    await tx`INSERT INTO time_entry_audit
      (time_entry_id, changed_by_employee, change_kind, old_values, new_values, reason)
      VALUES (${d.entryId}, ${m.employeeId}, 'correction_requested',
              ${tx.json({ status: entry.status, break_minutes: entry.break_minutes })},
              ${tx.json({ corrected_break: d.correctedBreak ?? null })},
              ${d.reason})`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id)
      VALUES ('member', ${m.accountId}, 'time.correction_requested', 'time_entry', ${d.entryId})`;
  });
  revalidatePath("/portal/time");
  return { ok: true };
}

// ---------- Availability & time off ----------

const availabilitySchema = z.object({
  weekday: z.coerce.number().int().min(0).max(6),
  from: z.string().regex(/^\d{2}:\d{2}$/),
  to: z.string().regex(/^\d{2}:\d{2}$/),
});

export async function setAvailability(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const m = await memberOrNull();
  if (!m) return { error: "Please sign in again." };
  const parsed = availabilitySchema.safeParse({
    weekday: formData.get("weekday"),
    from: formData.get("from"),
    to: formData.get("to"),
  });
  if (!parsed.success) return { error: "Invalid availability." };
  const d = parsed.data;
  if (d.from >= d.to) return { error: "End time must be after start time." };

  await sql`INSERT INTO availability (employee_id, weekday, available_from, available_to)
    VALUES (${m.employeeId}, ${d.weekday}, ${d.from}, ${d.to})
    ON CONFLICT (employee_id, weekday, available_from) DO NOTHING`;
  await auditLog({ actorType: "member", actorId: m.accountId,
    action: "availability.set", entityType: "member", entityId: m.accountId });
  revalidatePath("/portal/schedule");
  return { ok: true };
}

const timeOffSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3).max(300),
});

export async function requestTimeOff(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const m = await memberOrNull();
  if (!m) return { error: "Please sign in again." };
  const parsed = timeOffSchema.safeParse({
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return { error: "Check the dates and reason." };
  const d = parsed.data;
  if (d.endDate < d.startDate) return { error: "End date before start date." };

  // status forced 'pending' — members can never self-approve
  await sql`INSERT INTO time_off_requests (employee_id, start_date, end_date, reason, status)
    VALUES (${m.employeeId}, ${d.startDate}, ${d.endDate}, ${d.reason}, 'pending')`;
  await auditLog({ actorType: "member", actorId: m.accountId,
    action: "time_off.requested", entityType: "member", entityId: m.accountId });
  revalidatePath("/portal/schedule");
  return { ok: true };
}

// ---------- Announcements ----------

export async function acknowledgeAnnouncement(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const m = await memberOrNull();
  if (!m) return { error: "Please sign in again." };
  const announcementId = z.string().uuid().safeParse(formData.get("announcementId"));
  if (!announcementId.success) return { error: "Invalid announcement." };
  // RLS: can only insert own acknowledgement; announcement must be visible to them
  const [visible] = await sql`SELECT id FROM announcements WHERE id = ${announcementId.data}`;
  if (!visible) return { error: "Announcement not found." };
  await sql`INSERT INTO announcement_acknowledgements (announcement_id, employee_id)
    VALUES (${announcementId.data}, ${m.employeeId})
    ON CONFLICT DO NOTHING`;
  revalidatePath("/portal/dashboard");
  return { ok: true };
}
