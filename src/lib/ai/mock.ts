import type { z } from "zod";
import { AIValidationError, type AIProvider, type StructuredRequest } from "./provider";

/**
 * Deterministic test provider enabled ONLY when `AI_PROVIDER=mock`.
 * Exercises the exact same Zod schemas, approval UI, and DB writes without
 * external network calls or API quota.
 */
export class MockAIProvider implements AIProvider {
  readonly name = "mock";

  async generateStructured<T extends z.ZodTypeAny>(req: StructuredRequest<T>): Promise<z.infer<T>> {
    let candidate: unknown;

    if (req.task === "analyze_inbox") {
      const contentMatch = req.prompt.match(/INBOX_CONTENT:\s*([\s\S]*?)\n---/);
      const content = (contentMatch?.[1] ?? req.prompt).trim();
      const lower = content.toLowerCase();

      if (lower.includes(" and ") && lower.includes("someone")) {
        const parts = content.split(/\s+and\s+/i);
        candidate = {
          primaryType: "multiple",
          confidence: 0.84,
          summary: "Found 2 items: a task and a follow-up with missing details.",
          suggestions: [
            {
              itemType: "task",
              title: parts[0].trim().slice(0, 120),
              priority: "high",
              estimatedMinutes: 20,
              categoryHint: "Personal",
              missingDetails: null,
            },
            {
              itemType: "task",
              title: parts.slice(1).join(" and ").trim().slice(0, 120),
              priority: "normal",
              estimatedMinutes: 15,
              categoryHint: "Work",
              missingDetails: "Who do you need to contact?",
            },
          ],
          clarifyingQuestions: ["Who should you contact about this?"],
        };
      } else if (lower.includes("idea") || lower.includes("maybe")) {
        candidate = {
          primaryType: "idea",
          confidence: 0.91,
          summary: "Looks like an idea worth saving to Knowledge.",
          suggestions: [
            {
              itemType: "idea",
              title: content.slice(0, 100),
              description: content,
              priority: "low",
              categoryHint: "Personal",
            },
          ],
          clarifyingQuestions: [],
        };
      } else {
        candidate = {
          primaryType: "task",
          confidence: 0.88,
          summary: "Identified as an actionable task.",
          suggestions: [
            {
              itemType: "task",
              title: content.slice(0, 120),
              priority: lower.includes("urgent") ? "urgent" : "normal",
              estimatedMinutes: 30,
              categoryHint: "Personal",
            },
          ],
          clarifyingQuestions: [],
        };
      }
    } else if (req.task === "breakdown_task") {
      candidate = {
        subtasks: [
          { title: "Gather required info and links", estimatedMinutes: 10 },
          { title: "Draft the first version", estimatedMinutes: 25 },
          { title: "Review and finalize", estimatedMinutes: 15 },
        ],
      };
    } else if (req.task === "daily_briefing") {
      candidate = {
        summary:
          "Your day is balanced with open buffer time. Focus on your top priority first while energy is highest.",
        recommendations: [
          { title: "Start with your #1 priority", reason: "Clears your highest-impact item early." },
          { title: "Process unprocessed Inbox items", reason: "Keeps commitments from slipping through." },
        ],
      };
    } else {
      // assistant_turn
      const msgMatch = req.prompt.match(/USER_MESSAGE:\s*([\s\S]*?)\n---/);
      const message = (msgMatch?.[1] ?? req.prompt).trim();
      const lower = message.toLowerCase();

      if (lower.startsWith("add ") || lower.startsWith("create ") || lower.includes("remind me to")) {
        const title = message
          .replace(/^(add|create)\s+(a\s+)?(task\s+)?(to\s+)?/i, "")
          .replace(/^remind me to\s+/i, "")
          .trim() || "New task";
        candidate = {
          reply: `I can create the task "${title}" for you. Please approve below to save it.`,
          clarifyingQuestion: null,
          proposedActions: [
            {
              type: "create_task",
              label: `Create task: ${title}`,
              title,
              priority: lower.includes("urgent") ? "urgent" : "normal",
              estimatedMinutes: 30,
            },
          ],
        };
      } else {
        candidate = {
          reply: "I'm ready to help organize your day. Ask me to add a task, reschedule something, or review priorities.",
          clarifyingQuestion: null,
          proposedActions: [],
        };
      }
    }

    const parsed = req.schema.safeParse(candidate);
    if (!parsed.success) {
      throw new AIValidationError("Mock provider produced invalid schema output.");
    }
    return parsed.data;
  }
}
