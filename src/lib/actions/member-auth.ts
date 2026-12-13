"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { login, logout } from "@/lib/auth/login";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(3).max(120),
  password: z.string().min(1).max(200),
});

export type MemberLoginState = { error?: string };

export async function memberLoginAction(
  _prev: MemberLoginState,
  formData: FormData,
): Promise<MemberLoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Invalid email or password." };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown-ip";
  const result = await login("member", parsed.data.email, parsed.data.password, ip);
  if (!result.ok) return { error: result.error };
  redirect("/portal/dashboard");
}

export async function memberLogoutAction(): Promise<void> {
  await logout();
  redirect("/portal/login");
}
