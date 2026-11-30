import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth/components/login-form";
import { safeRedirectPath } from "@/lib/routes";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-muted" aria-hidden />}>
      <LoginFormWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginFormWithParams({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? safeRedirectPath(params.next) : undefined;
  const notice =
    params.error === "confirmation_failed"
      ? "That confirmation link is invalid or has expired. Try signing in, or sign up again."
      : undefined;

  return <LoginForm next={next} notice={notice} />;
}
