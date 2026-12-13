import { redirect } from "next/navigation";
import { logout } from "@/lib/auth/login";

export const dynamic = "force-dynamic";

export default async function AdminLogoutPage() {
  await logout();
  redirect("/admin/login");
}
