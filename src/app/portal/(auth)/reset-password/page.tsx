import { ResetPasswordForm } from "@/components/auth/password-reset";

export const metadata = { title: "Set new password" };

export default async function PortalResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;
  return (
    <div className="grid min-h-screen place-items-center bg-forest px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8">
        <h1 className="text-2xl font-black text-forest">Choose a new password</h1>
        <div className="mt-6">
          {sp.token ? (
            <ResetPasswordForm token={sp.token} />
          ) : (
            <p role="alert" className="rounded-lg bg-red-50 p-3 font-semibold text-red-800">
              This link is missing its reset code. Request a new reset link.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
