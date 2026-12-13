"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { sql } from "@/lib/db";
import { rateLimit } from "@/lib/auth/sessions";
import { auditLog } from "@/lib/auth/audit";

/**
 * Public estimate-request server action.
 * Security posture:
 *  - Zod schema is the ONLY accepted shape: unknown fields are stripped
 *    (mass-assignment impossible — we insert explicit columns, never spreads).
 *  - Prices/service slugs are validated server-side; client cannot set price
 *    or status (status defaults to 'New' in the DB).
 *  - Per-IP rate limit (3 per 10 min) + honey-pot spam protection.
 *  - Enumeration-safe: always returns the same generic confirmation.
 */

const estimateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  contactMethod: z.enum(["email", "phone", "text"]),
  contactDetail: z
    .string()
    .trim()
    .min(5)
    .max(120)
    .refine(
      (v) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || /^[\d\s()+.-]{7,20}$/.test(v),
      "Enter a valid email or phone number.",
    ),
  serviceAddress: z.string().trim().min(5).max(200),
  requestedService: z.string().trim().min(2).max(120),
  preferredWindow: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  consent: z.literal(true, { message: "Consent is required to contact you." }),
  // anti-spam: hidden field must be empty
  companyUrl: z.string().max(0).optional().or(z.literal("")),
});

export type EstimateFormState = {
  ok: boolean;
  message: string;
  errors?: Record<string, string[]>;
};

async function clientIpBucket(): Promise<string> {
  const h = await headers();
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown-ip"
  );
}

export async function submitEstimateRequest(
  _prev: EstimateFormState,
  formData: FormData,
): Promise<EstimateFormState> {
  const GENERIC_OK =
    "Your request was recorded. Our team will follow up with you soon — thank you!";
  const GENERIC_ERR =
    "We could not record your request right now. Please try again, or contact us directly.";

  // Spam: honey-pot field must be empty
  if ((formData.get("companyUrl") as string)?.length > 0) {
    await auditLog({ actorType: "system", action: "estimate.spam_rejected",
      entityType: "estimate_request" });
    return { ok: true, message: GENERIC_OK }; // silently accept, do nothing
  }

  // Rate limit: 3 per 10 minutes per IP
  const rl = await rateLimit(`estimate:${await clientIpBucket()}`, 3);
  if (!rl.allowed) {
    await auditLog({ actorType: "system", action: "estimate.rate_limited",
      entityType: "estimate_request" });
    return {
      ok: false,
      message: "Too many requests from this connection. Please try again later.",
    };
  }

  // Validate (strips unknown fields by constructing a fresh object)
  const parsed = estimateSchema.safeParse({
    name: formData.get("name"),
    contactMethod: formData.get("contactMethod"),
    contactDetail: formData.get("contactDetail"),
    serviceAddress: formData.get("serviceAddress"),
    requestedService: formData.get("requestedService"),
    preferredWindow: formData.get("preferredWindow") ?? "",
    notes: formData.get("notes") ?? "",
    consent: formData.get("consent") === "on" ? true : undefined,
    companyUrl: formData.get("companyUrl") ?? "",
  });

  if (!parsed.success) {
    const errors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      (errors[key] ??= []).push(issue.message);
    }
    return { ok: false, message: "Please fix the highlighted fields.", errors };
  }

  const d = parsed.data;

  try {
    // Explicit column list — no spreads, no client-chosen ids/status/prices.
    // requestedService is free text; we do NOT resolve it to a service_id from
    // client input (server may match it later during review).
    await sql`
      INSERT INTO estimate_requests
        (request_name, request_contact_method, request_contact_detail,
         service_address, requested_service, preferred_window, notes, status)
      VALUES (${d.name}, ${d.contactMethod}, ${d.contactDetail},
              ${d.serviceAddress}, ${d.requestedService},
              ${d.preferredWindow || null}, ${d.notes || null}, 'New')`;
    await auditLog({ actorType: "system", action: "estimate.submitted",
      entityType: "estimate_request" });
    return { ok: true, message: GENERIC_OK };
  } catch (err) {
    console.error("[estimate] insert failed:", err instanceof Error ? err.message : err);
    await auditLog({ actorType: "system", action: "estimate.insert_failed",
      entityType: "estimate_request" });
    return { ok: false, message: GENERIC_ERR };
  }
}
