import { z } from "zod";
import { isValidTimeZone } from "@/lib/dates";

export const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Enter a name.").max(100, "Keep it under 100 characters."),
  timezone: z
    .string()
    .trim()
    .refine(isValidTimeZone, "Choose a valid timezone."),
});

export type ProfileFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
};
