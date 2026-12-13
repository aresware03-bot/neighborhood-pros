import { requireAdminPage } from "@/lib/auth/admin-guard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Access denied" };

export default async function DeniedPage({
  searchParams,
}: {
  searchParams: Promise<{ perm?: string }>;
}) {
  await requireAdminPage();
  const sp = await searchParams;
  return (
    <div className="rounded-2xl border border-amber-400 bg-amber-50 p-10 text-center">
      <p className="text-2xl font-black text-amber-800">Access denied</p>
      <p className="mt-2 text-charcoal">
        Your role does not have permission for{" "}
        <code className="rounded bg-white px-2 py-0.5 font-bold">{sp.perm ?? "this area"}</code>.
        This attempt has been logged. If you believe this is a mistake, contact
        an owner.
      </p>
    </div>
  );
}
