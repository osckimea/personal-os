"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import { profileSchema, type ProfileFormState } from "./schemas";
import { planningPreferencesSchema } from "@/lib/planning/preferences";
import type { Json } from "@/types/database";

export async function updateProfile(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName"),
    timezone: formData.get("timezone"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data.displayName, timezone: parsed.data.timezone })
    .eq("id", user.id);

  if (error) return { status: "error", message: "Couldn't save your settings. Please try again." };

  revalidatePath("/", "layout");
  return { status: "success", message: "Settings saved." };
}

export async function updatePlanningPreferences(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await requireUser();
  const parsed = planningPreferencesSchema.safeParse({
    dayStart: formData.get("dayStart"),
    dayEnd: formData.get("dayEnd"),
    bufferMinutes: formData.get("bufferMinutes"),
    maxAllocatedPercent: formData.get("maxAllocatedPercent"),
    defaultTaskMinutes: formData.get("defaultTaskMinutes"),
    maxDailyPriorities: formData.get("maxDailyPriorities"),
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const existingPrefs =
    user.preferences && typeof user.preferences === "object" && !Array.isArray(user.preferences)
      ? (user.preferences as Record<string, Json | undefined>)
      : {};

  const nextPrefs: Json = {
    ...existingPrefs,
    planning: parsed.data,
  };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ preferences: nextPrefs })
    .eq("id", user.id);

  if (error) return { status: "error", message: "Couldn't save planning preferences." };

  revalidatePath("/settings");
  revalidatePath("/today");
  return { status: "success", message: "Planning preferences saved." };
}
