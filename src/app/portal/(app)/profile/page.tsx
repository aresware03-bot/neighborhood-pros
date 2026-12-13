import { requireMemberPage } from "@/lib/auth/member-guard";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const m = await requireMemberPage();
  const [me] = await sql`SELECT display_name, role_id, email FROM member_accounts
    WHERE id = ${m.accountId}`;
  return (
    <>
      <h1 className="text-2xl font-black text-forest">Profile</h1>
      <dl className="mt-4 grid gap-2 rounded-xl border border-sage-dark bg-white p-4 text-sm">
        <div><dt className="inline font-bold">Name: </dt><dd className="inline">{me.display_name}</dd></div>
        <div><dt className="inline font-bold">Email: </dt><dd className="inline">{me.email}</dd></div>
        <div><dt className="inline font-bold">Role: </dt><dd className="inline">{me.role_id}</dd></div>
      </dl>
      <p className="mt-3 text-sm text-charcoal-light">
        Role, pay, and employment details are managed by your administrator.
      </p>
      <form action="/portal/logout" className="mt-4">
        <button className="rounded-lg border border-sage-dark bg-white px-5 py-2.5 font-bold text-forest">Sign out</button>
      </form>
    </>
  );
}
