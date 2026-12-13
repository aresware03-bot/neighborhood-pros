"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/rbac";
import { storeTotpSecret, enableTotp, verifyTotp } from "@/lib/auth/totp";
import { auditLog } from "@/lib/auth/audit";

const schema = z.object({
  accountId: z.string().uuid(),
  secret: z.string().min(16).max(64),
  code: z.string().regex(/^\d{6}$/),
});

export async function enableTotpAction(
  _prev: { error?: string; ok?: boolean },
  formData: FormData,
): Promise<{ error?: string; ok?: boolean }> {
  let actor;
  try {
    actor = await requirePermission("settings.manage");
  } catch {
    return { error: "Permission denied." };
  }
  const parsed = schema.safeParse({
    accountId: formData.get("accountId"),
    secret: formData.get("secret"),
    code: formData.get("code"),
  });
  if (!parsed.success) return { error: "Enter the 6-digit code." };

  // Only allow enrolling one's OWN account (prevent enrolling for others / IDOR)
  if (parsed.data.accountId !== actor.accountId) {
    return { error: "You can only enroll your own account." };
  }

  // Verify the code BEFORE enabling, against the candidate secret
  if (!verifyTotp(parsed.data.secret, actor.accountId.slice(0, 8), parsed.data.code)) {
    return { error: "That code is not valid — check your authenticator and try again." };
  }

  await storeTotpSecret(actor.accountId, parsed.data.secret);
  await enableTotp(actor.accountId);
  await auditLog({ actorType: "founder", actorId: actor.accountId,
    action: "mfa.enabled", entityType: "auth", entityId: actor.accountId });
  revalidatePath("/admin/settings");
  return { ok: true };
}
