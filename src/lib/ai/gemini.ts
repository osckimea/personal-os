import "server-only";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { AIConfigError, AIValidationError, type AIProvider, type StructuredRequest } from "./provider";

const DEFAULT_MODEL = "gemini-3.8-flash";

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  private readonly client: GoogleGenAI;
  private readonly model: string;

  constructor(apiKey: string, model = DEFAULT_MODEL) {
    if (!apiKey) throw new AIConfigError();
    this.client = new GoogleGenAI({ apiKey });
    this.model = model;
  }

  async generateStructured<T extends z.ZodTypeAny>(req: StructuredRequest<T>): Promise<z.infer<T>> {
    const jsonSchema = z.toJSONSchema(req.schema);

    const interaction = await this.client.interactions.create({
      model: this.model,
      system_instruction: req.system,
      input: req.prompt,
      response_mime_type: "application/json",
      response_format: jsonSchema as Record<string, unknown>,
      // Opt out of server-side retention for private personal productivity data.
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new AIValidationError("Gemini returned an empty response.");
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new AIValidationError("Gemini returned non-JSON output.");
    }

    const validated = req.schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AIValidationError("Gemini output did not match the expected structure.");
    }
    return validated.data;
  }
}
