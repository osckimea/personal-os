"use client";

import Link from "next/link";
import { useActionState, useSyncExternalStore } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/form-field";
import { signup } from "../actions";
import { initialAuthState } from "../schemas";

const subscribe = () => () => {};
const getBrowserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const getServerTimezone = () => "UTC";

export function SignupForm() {
  const [state, action, pending] = useActionState(signup, initialAuthState);
  // Detect the user's timezone in the browser; the DB trigger validates it.
  const timezone = useSyncExternalStore(subscribe, getBrowserTimezone, getServerTimezone);

  if (state.status === "check_email") {
    return (
      <Card>
        <CardHeader className="items-center text-center">
          <MailCheck className="mb-2 size-10 text-primary" aria-hidden />
          <CardTitle className="text-xl">
            <h1>Check your email</h1>
          </CardTitle>
          <CardDescription>{state.message}</CardDescription>
        </CardHeader>
        <CardFooter className="justify-center">
          <Link href="/login" className="text-sm font-medium underline-offset-4 hover:underline">
            Back to sign in
          </Link>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>Create your Personal OS</h1>
        </CardTitle>
        <CardDescription>Takes less than a minute.</CardDescription>
      </CardHeader>
      <form action={action} noValidate>
        <CardContent className="grid gap-4">
          {state.status === "error" && state.message ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
              {state.message}
            </p>
          ) : null}
          <FormField
            label="What should we call you?"
            name="displayName"
            autoComplete="given-name"
            required
            defaultValue={state.values?.displayName}
            errors={state.fieldErrors?.displayName}
          />
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state.values?.email}
            errors={state.fieldErrors?.email}
          />
          <FormField
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            hint="At least 8 characters."
            errors={state.fieldErrors?.password}
          />
          <input type="hidden" name="timezone" value={timezone} />
          <p className="text-xs text-muted-foreground">
            Timezone: <span className="font-medium text-foreground">{timezone}</span> (you can change it later)
          </p>
        </CardContent>
        <CardFooter className="mt-6 flex flex-col gap-4">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Create account
          </Button>
          <p className="text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
