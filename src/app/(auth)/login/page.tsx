import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  // Only same-site paths are acceptable as a post-login destination.
  const nextPath = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  return <LoginForm nextPath={nextPath} />;
}
