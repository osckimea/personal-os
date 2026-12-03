import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page";
import { ProfileForm } from "@/features/settings/components/profile-form";
import { PlanningPreferencesForm } from "@/features/settings/components/planning-preferences-form";
import { parsePlanningPreferences } from "@/lib/planning/preferences";
import { requireUser } from "@/services/profile";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}

async function SettingsContent() {
  await connection();
  const user = await requireUser();
  const timezones = Intl.supportedValuesOf("timeZone");
  if (!timezones.includes(user.timezone)) timezones.unshift(user.timezone);
  const planningPreferences = parsePlanningPreferences(user.preferences);

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Profile</CardTitle>
          <CardDescription>{user.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm displayName={user.displayName ?? ""} timezone={user.timezone} timezones={timezones} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily planning</CardTitle>
          <CardDescription>
            Typical availability and buffer space used when preparing your daily plan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PlanningPreferencesForm preferences={planningPreferences} />
        </CardContent>
      </Card>
    </div>
  );
}
