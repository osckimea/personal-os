"use client";

import { useActionState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/form-field";
import type { PlanningPreferences } from "@/lib/planning/preferences";
import { updatePlanningPreferences } from "../actions";
import type { ProfileFormState } from "../schemas";

const initial: ProfileFormState = { status: "idle" };

export function PlanningPreferencesForm({ preferences }: { preferences: PlanningPreferences }) {
  const [state, action, pending] = useActionState(updatePlanningPreferences, initial);

  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    if (state.status === "error" && state.message) toast.error(state.message);
  }, [state]);

  return (
    <form action={action} className="grid max-w-md gap-4">
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label="Day starts"
          name="dayStart"
          type="time"
          defaultValue={preferences.dayStart}
          required
          errors={state.fieldErrors?.dayStart}
        />
        <FormField
          label="Day ends"
          name="dayEnd"
          type="time"
          defaultValue={preferences.dayEnd}
          required
          errors={state.fieldErrors?.dayEnd}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <FormField
          label="Max scheduled (%)"
          name="maxAllocatedPercent"
          type="number"
          min={25}
          max={95}
          defaultValue={preferences.maxAllocatedPercent}
          hint="Leaves the rest as open buffer."
          errors={state.fieldErrors?.maxAllocatedPercent}
        />
        <FormField
          label="Buffer between tasks (min)"
          name="bufferMinutes"
          type="number"
          min={0}
          max={60}
          defaultValue={preferences.bufferMinutes}
          errors={state.fieldErrors?.bufferMinutes}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <FormField
          label="Default task length (min)"
          name="defaultTaskMinutes"
          type="number"
          min={5}
          max={240}
          defaultValue={preferences.defaultTaskMinutes}
          errors={state.fieldErrors?.defaultTaskMinutes}
        />
        <FormField
          label="Daily priorities"
          name="maxDailyPriorities"
          type="number"
          min={1}
          max={7}
          defaultValue={preferences.maxDailyPriorities}
          errors={state.fieldErrors?.maxDailyPriorities}
        />
      </div>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Save planning preferences
        </Button>
      </div>
    </form>
  );
}
