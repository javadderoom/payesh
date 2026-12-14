import { redirect } from "next/navigation";
import { getCurrentUser } from "@/core/auth/auth-service";
import { ChangePasswordForm } from "./change-password-form";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/change-password");
  }
  return <ChangePasswordForm mustChange={user.mustChangePassword} />;
}
