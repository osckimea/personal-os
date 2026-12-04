import "server-only";
import { AIConfigError, type AIProvider } from "./provider";
import { GeminiProvider } from "./gemini";
import { MockAIProvider } from "./mock";

export function getAIProvider(): AIProvider {
  if (process.env.AI_PROVIDER === "mock") {
    return new MockAIProvider();
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AIConfigError();
  }
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  return new GeminiProvider(apiKey, model);
}

export function isAIConfigured(): boolean {
  return process.env.AI_PROVIDER === "mock" || Boolean(process.env.GEMINI_API_KEY?.trim());
}
