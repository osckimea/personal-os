import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page";
import { ProfileForm } from "@/features/settings/components/profile-form";
import { requireUser } from "@/services/profile";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden />}>
        <ProfileCard />
      </Suspense>
    </>
  );
}

async function ProfileCard() {
  await connection();
  const user = await requireUser();
  const timezones = Intl.supportedValuesOf("timeZone");
  if (!timezones.includes(user.timezone)) timezones.unshift(user.timezone);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Profile</CardTitle>
        <CardDescription>{user.email}</CardDescription>
      </CardHeader>
      <CardContent>
        <ProfileForm displayName={user.displayName ?? ""} timezone={user.timezone} timezones={timezones} />
      </CardContent>
    </Card>
  );
}
