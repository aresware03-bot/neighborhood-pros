"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { auditLog } from "@/lib/auth/audit";

export async function updateBusinessSetting(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const actor = await requirePermissionOr("settings.manage");
  if (!actor) return { error: "Permission denied." };

  const updates: Array<[string, string]> = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("setting:")) continue;
    updates.push([key.slice(8), String(value)]);
  }
  if (updates.length === 0) return { error: "Nothing to save." };

  for (const [key, raw] of updates) {
    let jsonValue: Parameters<typeof sql.json>[0];
    try { jsonValue = JSON.parse(raw) as Parameters<typeof sql.json>[0]; }
    catch { jsonValue = raw; }
    await sql`UPDATE business_settings SET value = ${sql.json(jsonValue)},
      updated_by = ${actor.accountId}, updated_at = now() WHERE key = ${key}`;
    await auditLog({ actorType: "founder", actorId: actor.accountId,
      action: "settings.updated", entityType: "business_setting",
      entityId: key });
  }
  revalidatePath("/admin/settings");
  return { ok: true };
}

async function requirePermissionOr(permission: string) {
  try {
    return await requirePermission(permission);
  } catch {
    return null;
  }
}

export async function updateServiceArea(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const actor = await requirePermissionOr("settings.manage");
  if (!actor) return { error: "Permission denied." };

  const schema = z.object({
    areaDescription: z.string().trim().min(5).max(300),
    neighborhoods: z.string().trim().max(300),
  });
  const parsed = schema.safeParse({
    areaDescription: formData.get("areaDescription"),
    neighborhoods: formData.get("neighborhoods"),
  });
  if (!parsed.success) return { error: "Check the service area text." };
  const hoods = parsed.data.neighborhoods
    .split(",").map((h) => h.trim()).filter(Boolean).slice(0, 30);

  await sql`UPDATE service_area_settings
    SET area_description = ${parsed.data.areaDescription},
        neighborhoods = ${sql.json(hoods)},
        updated_by = ${actor.accountId}, updated_at = now()
    WHERE id = 1`;
  await auditLog({ actorType: "founder", actorId: actor.accountId,
    action: "settings.service_area_updated", entityType: "service_area", entityId: "1" });
  revalidatePath("/admin/settings");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function upsertServicePrice(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const actor = await requirePermissionOr("settings.manage");
  if (!actor) return { error: "Permission denied." };

  const serviceId = String(formData.get("serviceId") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(serviceId)) return { error: "Invalid service." };

  const priceType = String(formData.get(`priceType:${serviceId}`) ?? "");
  if (!["starting_at", "custom_quote"].includes(priceType)) return { error: "Invalid price type." };

  let priceCents = 0;
  if (priceType === "starting_at") {
    const dollars = parseFloat(String(formData.get(`priceDollars:${serviceId}`) ?? ""));
    if (!Number.isFinite(dollars) || dollars < 0 || dollars > 100000) {
      return { error: "Invalid price." };
    }
    priceCents = Math.round(dollars * 100);
  }

  await sql.begin(async (tx) => {
    await tx`UPDATE service_prices SET archived_at = now()
      WHERE service_id = ${serviceId} AND archived_at IS NULL`;
    await tx`INSERT INTO service_prices (service_id, price_cents, price_type, label)
      VALUES (${serviceId}, ${priceCents}, ${priceType},
              ${priceType === "custom_quote" ? "Custom quote" : `Starting at $${priceCents / 100}`})`;
    await tx`INSERT INTO audit_logs (actor_type, actor_id, action, entity_type, entity_id, details)
      VALUES ('founder', ${actor.accountId}, 'pricing.updated', 'service', ${serviceId},
              ${tx.json({ price_type: priceType, price_cents: priceCents })})`;
  });
  revalidatePath("/admin/settings");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function toggleServiceActive(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  const actor = await requirePermissionOr("settings.manage");
  if (!actor) return { error: "Permission denied." };
  const serviceId = String(formData.get("serviceId") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(serviceId)) return { error: "Invalid service." };

  const [svc] = await sql`SELECT is_active FROM services WHERE id = ${serviceId}`;
  if (!svc) return { error: "Service not found." };
  await sql`UPDATE services SET is_active = ${!svc.is_active} WHERE id = ${serviceId}`;
  await auditLog({ actorType: "founder", actorId: actor.accountId,
    action: svc.is_active ? "service.paused" : "service.resumed",
    entityType: "service", entityId: serviceId });
  revalidatePath("/admin/settings");
  revalidatePath("/", "layout");
  return { ok: true };
}
