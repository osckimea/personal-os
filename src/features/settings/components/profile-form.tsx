"use client";

import { useActionState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormField } from "@/components/form-field";
import { updateProfile } from "../actions";
import type { ProfileFormState } from "../schemas";

const initial: ProfileFormState = { status: "idle" };

export function ProfileForm({
  displayName,
  timezone,
  timezones,
}: {
  displayName: string;
  timezone: string;
  timezones: string[];
}) {
  const [state, action, pending] = useActionState(updateProfile, initial);

  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    if (state.status === "error" && state.message) toast.error(state.message);
  }, [state]);

  const tzErrors = state.fieldErrors?.timezone;

  return (
    <form action={action} className="grid max-w-md gap-4">
      <FormField
        label="Display name"
        name="displayName"
        defaultValue={displayName}
        required
        errors={state.fieldErrors?.displayName}
      />
      <div className="grid gap-2">
        <Label htmlFor="timezone">Timezone</Label>
        <select
          id="timezone"
          name="timezone"
          defaultValue={timezone}
          aria-invalid={tzErrors ? true : undefined}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
        >
          {timezones.map((tz) => (
            <option key={tz} value={tz}>
              {tz.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">Used for your daily plan, reminders and dates.</p>
        {tzErrors ? (
          <p className="text-xs text-destructive" role="alert">
            {tzErrors[0]}
          </p>
        ) : null}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Save changes
        </Button>
      </div>
    </form>
  );
}
