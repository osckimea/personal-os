"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border p-10 text-center">
      <AlertTriangle className="size-8 text-destructive" aria-hidden />
      <h2 className="font-medium">Something went wrong</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        Your data is safe. Try again, and if the problem continues, reload the page.
      </p>
      {error.digest ? <p className="font-mono text-xs text-muted-foreground">Ref: {error.digest}</p> : null}
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
