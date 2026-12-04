import type { z } from "zod";

export type StructuredRequest<T extends z.ZodTypeAny> = {
  /** Logical operation name (used by logging & deterministic test providers). */
  task: "analyze_inbox" | "breakdown_task" | "daily_briefing" | "assistant_turn";
  system: string;
  prompt: string;
  schema: T;
};

/**
 * Replaceable AI provider interface.
 *
 * Feature code depends only on this interface, so Gemini can be swapped for
 * another model/vendor without rewriting application logic. All calls run
 * server-side; API keys never reach the browser.
 */
export interface AIProvider {
  readonly name: string;
  generateStructured<T extends z.ZodTypeAny>(req: StructuredRequest<T>): Promise<z.infer<T>>;
}

export class AIConfigError extends Error {
  constructor(message = "AI is not configured yet. Add GEMINI_API_KEY to .env.local to enable Gemini.") {
    super(message);
    this.name = "AIConfigError";
  }
}

export class AIValidationError extends Error {
  constructor(message = "The AI returned an unexpected response format. Please try again.") {
    super(message);
    this.name = "AIValidationError";
  }
}
