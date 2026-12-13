import { ForgotPassword } from "@/components/auth/password-reset";

export const metadata = { title: "Reset password" };

export default function AdminForgotPasswordPage() {
  return (
    <div className="grid min-h-screen place-items-center bg-forest px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8">
        <h1 className="text-2xl font-black text-forest">Reset your password</h1>
        <p className="mb-6 mt-1 text-sm text-charcoal-light">Founder accounts</p>
        <ForgotPassword accountType="founder" />
      </div>
    </div>
  );
}
