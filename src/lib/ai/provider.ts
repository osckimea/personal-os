/**
 * Placeholder for the AI provider abstraction (Phase 3).
 *
 * The rest of the app depends only on this interface, so Gemini can be
 * swapped for another provider without touching feature code. All calls run
 * server-side; API keys never reach the browser.
 */
export interface AIProvider {
  /** Generate a structured object validated against a schema by the caller. */
  generateStructured<T>(input: { system: string; prompt: string; jsonSchema: object }): Promise<T>;
}
