import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

import type { Json } from "@/types/database";

export type CurrentUser = {
  id: string;
  email: string | null;
  displayName: string | null;
  timezone: string;
  preferences: Json;
};

/**
 * Returns the signed-in user's identity and profile, or redirects to /login.
 * Cached per request so layouts and pages can both call it cheaply.
 */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("display_name, timezone, preferences")
    .eq("id", claims.sub)
    .maybeSingle();

  if (error) throw new Error(`Failed to load profile: ${error.message}`);

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    displayName: profile?.display_name ?? null,
    timezone: profile?.timezone ?? "UTC",
    preferences: profile?.preferences ?? {},
  };
});
