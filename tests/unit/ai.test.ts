import { describe, expect, it } from "vitest";
import { MockAIProvider } from "@/lib/ai/mock";
import {
  assistantTurnSchema,
  dailyBriefingSchema,
  inboxAnalysisSchema,
  proposedActionSchema,
  taskBreakdownSchema,
} from "@/lib/ai/schemas";

describe("AI structured schemas", () => {
  it("rejects unauthorized action types outside the controlled allowlist", () => {
    const res = proposedActionSchema.safeParse({
      type: "drop_table",
      label: "Drop tasks",
    });
    expect(res.success).toBe(false);
  });

  it("validates controlled create_task and reschedule_task actions", () => {
    expect(
      proposedActionSchema.safeParse({
        type: "create_task",
        label: "Create task: Buy milk",
        title: "Buy milk",
        priority: "normal",
      }).success,
    ).toBe(true);

    expect(
      proposedActionSchema.safeParse({
        type: "reschedule_task",
        label: "Move Python session",
        taskId: "not-a-uuid",
        taskTitle: "Python session",
      }).success,
    ).toBe(false);
  });
});

describe("MockAIProvider", () => {
  const provider = new MockAIProvider();

  it("splits multi-item ambiguous inbox captures and asks a clarifying question", async () => {
    const out = await provider.generateStructured({
      task: "analyze_inbox",
      system: "",
      prompt: "INBOX_CONTENT: Renew subscription next Friday and contact someone about the project\n---",
      schema: inboxAnalysisSchema,
    });
    expect(out.primaryType).toBe("multiple");
    expect(out.suggestions).toHaveLength(2);
    expect(out.clarifyingQuestions.length).toBeGreaterThan(0);
  });

  it("identifies ideas cleanly", async () => {
    const out = await provider.generateStructured({
      task: "analyze_inbox",
      system: "",
      prompt: "INBOX_CONTENT: Idea: build a minimalist recipe tracker\n---",
      schema: inboxAnalysisSchema,
    });
    expect(out.primaryType).toBe("idea");
    expect(out.suggestions[0].itemType).toBe("idea");
  });

  it("generates validated task breakdown and daily briefing", async () => {
    const bd = await provider.generateStructured({
      task: "breakdown_task",
      system: "",
      prompt: "TASK_TITLE: Prepare tax return\n---",
      schema: taskBreakdownSchema,
    });
    expect(bd.subtasks.length).toBeGreaterThanOrEqual(3);

    const brief = await provider.generateStructured({
      task: "daily_briefing",
      system: "",
      prompt: "DATE: 2026-12-05\n---",
      schema: dailyBriefingSchema,
    });
    expect(brief.summary.length).toBeGreaterThan(10);
  });

  it("proposes a controlled create_task action for natural-language requests", async () => {
    const turn = await provider.generateStructured({
      task: "assistant_turn",
      system: "",
      prompt: "USER_MESSAGE: Add a task to buy coffee beans\n---",
      schema: assistantTurnSchema,
    });
    expect(turn.proposedActions).toHaveLength(1);
    expect(turn.proposedActions[0].type).toBe("create_task");
  });
});
