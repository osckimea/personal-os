import { z } from "zod";

/** Trim + lowercase before validating, so pasted " Me@Example.com " is accepted. */
const emailField = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Enter your password."),
});

export const signupSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Tell us what to call you.")
    .max(100, "Keep it under 100 characters."),
  email: emailField,
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(72, "Use at most 72 characters."),
  timezone: z.string().trim().max(64).default("UTC"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;

export type AuthFormState = {
  status: "idle" | "error" | "check_email";
  message?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
  /** Echo non-secret values back so the form doesn't clear on error. */
  values?: { email?: string; displayName?: string };
};

export const initialAuthState: AuthFormState = { status: "idle" };
