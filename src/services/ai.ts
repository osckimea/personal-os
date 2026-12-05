import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";
import { listCategories } from "@/services/categories";
import { captureInboxItem } from "@/services/inbox";
import { completeTask, createTask, deferTask, listTasks, updateTask } from "@/services/tasks";
import { createReminder } from "@/services/reminders";
import { createGoal, listGoals } from "@/services/goals";
import { createEvent } from "@/services/events";
import { getDailyPlanView } from "@/services/planning";
import { getAIProvider } from "@/lib/ai";
import {
  assistantTurnSchema,
  dailyBriefingSchema,
  inboxAnalysisSchema,
  proposedActionSchema,
  taskBreakdownSchema,
  type DailyBriefing,
  type InboxAnalysis,
  type ProposedAction,
  type TaskBreakdown,
} from "@/lib/ai/schemas";
import type { Database, Json } from "@/types/database";

export type AIMessageRow = Database["public"]["Tables"]["ai_messages"]["Row"];

/**
 * 1. Analyze an unprocessed inbox item with AI.
 * Preserves `inbox_items.content` unchanged; saves analysis in `ai_metadata`
 * and `ai_confidence`, setting `status = 'needs_clarification'` when questions exist.
 */
export async function analyzeInboxItemWithAI(inboxItemId: string): Promise<InboxAnalysis> {
  const user = await requireUser();
  const supabase = await createClient();

  const [{ data: item, error: fErr }, categories] = await Promise.all([
    supabase
      .from("inbox_items")
      .select("*")
      .eq("id", inboxItemId)
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .single(),
    listCategories(),
  ]);

  if (fErr || !item) throw new Error("Inbox item not found.");

  const provider = getAIProvider();
  const nowIso = new Date().toISOString();
  const categoryNames = categories.map((c) => c.name).join(", ");

  const analysis = await provider.generateStructured({
    task: "analyze_inbox",
    schema: inboxAnalysisSchema,
    system:
      "You are the AI intake parser for Personal OS, a single-user personal productivity app. " +
      "Analyze the user's raw inbox note and extract 1 or more structured items (task, event, note, idea, or goal). " +
      "If the note mentions multiple distinct responsibilities, split them into separate suggestions. " +
      "If important details are missing or ambiguous (e.g. 'contact someone'), include a concise clarifying question — only when genuinely needed. " +
      "Convert relative dates (like 'tomorrow' or 'next Friday') to ISO-8601 UTC timestamps using the provided current date and user timezone. " +
      "Return ONLY valid JSON matching the schema.",
    prompt: [
      `CURRENT_UTC: ${nowIso}`,
      `USER_TIMEZONE: ${user.timezone}`,
      `CATEGORIES: ${categoryNames || "Personal, Work, Health, Home, Finances, Learning"}`,
      `INBOX_CONTENT: ${item.content}`,
      "---",
    ].join("\n"),
  });

  const nextStatus =
    analysis.clarifyingQuestions.length > 0 ? "needs_clarification" : item.status === "processed" ? "processed" : "unprocessed";

  const { error: uErr } = await supabase
    .from("inbox_items")
    .update({
      item_type: analysis.primaryType,
      status: nextStatus,
      ai_confidence: analysis.confidence,
      ai_metadata: analysis as unknown as NonNullable<Json>,
    })
    .eq("id", inboxItemId)
    .eq("user_id", user.id);

  if (uErr) throw new Error(`Failed to save AI analysis: ${uErr.message}`);
  return analysis;
}

/**
 * 2. Generate concrete subtask suggestions for a task (read-only preview;
 * user selects and confirms which subtasks to save).
 */
export async function breakdownTaskWithAI(taskId: string): Promise<TaskBreakdown> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: task, error } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("user_id", user.id)
    .is("deleted_at", null)
    .single();

  if (error || !task) throw new Error("Task not found.");

  const provider = getAIProvider();
  return provider.generateStructured({
    task: "breakdown_task",
    schema: taskBreakdownSchema,
    system:
      "You break down a personal task into 3 to 6 concrete, immediately actionable subtasks with realistic minute estimates. " +
      "Keep titles crisp and verb-led. Return ONLY valid JSON matching the schema.",
    prompt: [
      `TASK_TITLE: ${task.title}`,
      task.description ? `TASK_NOTES: ${task.description}` : null,
      task.estimated_minutes ? `TOTAL_ESTIMATE_MINUTES: ${task.estimated_minutes}` : null,
      "---",
    ]
      .filter(Boolean)
      .join("\n"),
  });
}

/**
 * 3. Generate a concise daily briefing & priority recommendations from today's
 * live plan and outstanding tasks. Read-only — never modifies the user's plan.
 */
export async function generateDailyBriefingWithAI(): Promise<DailyBriefing> {
  const user = await requireUser();
  const planView = await getDailyPlanView(undefined, { autoGenerate: false });
  const provider = getAIProvider();

  const plannedLines = planView.items.map(
    (i) =>
      `- ${i.event?.title ?? i.task?.title ?? "Untitled"} (${i.is_priority ? "priority" : "regular"}, status: ${i.task?.status ?? "event"})`,
  );
  const unscheduledLines = planView.unscheduledTasks
    .slice(0, 10)
    .map((t) => `- ${t.title} (priority: ${t.priority}, due: ${t.due_at ?? "none"}, deferred: ${t.defer_count})`);

  return provider.generateStructured({
    task: "daily_briefing",
    schema: dailyBriefingSchema,
    system:
      "You are the calm morning planning assistant for Personal OS. " +
      "Give a brief, grounded 2-3 sentence summary of the user's day and up to 3 concrete priority recommendations. " +
      "Avoid fluff or guilt. Return ONLY valid JSON matching the schema.",
    prompt: [
      `DATE: ${planView.planDate}`,
      `USER_TIMEZONE: ${user.timezone}`,
      `PLAN_SUMMARY: ${planView.plan?.ai_summary ?? "No plan generated yet"}`,
      `PLANNED_ITEMS:\n${plannedLines.join("\n") || "(none)"}`,
      `UNSCHEDULED_POOL:\n${unscheduledLines.join("\n") || "(none)"}`,
      `UNFINISHED_FROM_YESTERDAY: ${planView.unfinishedFromPrior.length}`,
      "---",
    ].join("\n"),
  });
}

/**
 * 4. Global AI Assistant conversation & controlled server-side action proposals.
 */
export async function listAIMessages(limit = 30): Promise<AIMessageRow[]> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("ai_messages")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) throw new Error(`Failed to load assistant history: ${error.message}`);
  return data ?? [];
}

export async function clearAIMessages(): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase.from("ai_messages").delete().eq("user_id", user.id);
  if (error) throw new Error(`Failed to clear history: ${error.message}`);
}

export async function sendAssistantMessage(userMessage: string): Promise<AIMessageRow> {
  const user = await requireUser();
  const supabase = await createClient();

  // Save the user's message first
  const { error: uErr } = await supabase.from("ai_messages").insert({
    user_id: user.id,
    role: "user",
    content: userMessage,
    proposed_actions: [],
    action_status: "none",
  });
  if (uErr) throw new Error(`Failed to save message: ${uErr.message}`);

  // Gather bounded, read-only user context
  const [tasks, categories, goals, recent] = await Promise.all([
    listTasks(),
    listCategories(),
    listGoals(),
    listAIMessages(10),
  ]);

  const activeTasks = tasks
    .filter((t) => ["inbox", "pending", "in_progress", "waiting", "deferred"].includes(t.status))
    .slice(0, 30);

  const taskContext = activeTasks
    .map(
      (t) =>
        `id=${t.id} | title="${t.title}" | priority=${t.priority} | status=${t.status} | deferred=${t.defer_count} | due=${t.due_at ?? "none"}`,
    )
    .join("\n");

  const goalContext = goals
    .filter((g) => g.status === "active")
    .slice(0, 10)
    .map((g) => `title="${g.title}" | target=${g.target_date ?? "none"}`)
    .join("\n");

  const historyContext = recent
    .slice(-6)
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n");

  const provider = getAIProvider();
  const turn = await provider.generateStructured({
    task: "assistant_turn",
    schema: assistantTurnSchema,
    system:
      "You are the Personal OS AI Assistant. Help the user manage tasks, priorities, goals, reminders, calendar events, and inbox items calmly and accurately. " +
      "You CANNOT modify the database directly; instead, propose controlled actions in `proposedActions` (allowed types: create_task, reschedule_task, complete_task, defer_task, capture_inbox, create_note, create_reminder, create_goal, create_event) that the user will explicitly approve. " +
      "For reschedule_task, complete_task, or defer_task, ONLY use a `taskId` from ACTIVE_TASKS below. If multiple tasks match the user's request, do NOT guess — ask a `clarifyingQuestion` instead and leave `proposedActions` empty. " +
      "Return ONLY valid JSON matching the schema.",
    prompt: [
      `CURRENT_UTC: ${new Date().toISOString()}`,
      `USER_TIMEZONE: ${user.timezone}`,
      `CATEGORIES: ${categories.map((c) => c.name).join(", ")}`,
      `ACTIVE_GOALS:\n${goalContext || "(none)"}`,
      `ACTIVE_TASKS:\n${taskContext || "(none)"}`,
      `RECENT_CONVERSATION:\n${historyContext || "(none)"}`,
      `USER_MESSAGE: ${userMessage}`,
      "---",
    ].join("\n"),
  });

  const hasActions = turn.proposedActions.length > 0;
  const replyText = turn.clarifyingQuestion
    ? `${turn.reply}\n\n${turn.clarifyingQuestion}`
    : turn.reply;

  const { data: saved, error: aErr } = await supabase
    .from("ai_messages")
    .insert({
      user_id: user.id,
      role: "assistant",
      content: replyText,
      proposed_actions: turn.proposedActions as unknown as NonNullable<Json>,
      action_status: hasActions ? "pending" : "none",
    })
    .select("*")
    .single();

  if (aErr || !saved) throw new Error(`Failed to save assistant reply: ${aErr?.message}`);
  return saved;
}

/**
 * Execute approved proposed actions for an assistant message through
 * controlled service functions (RLS + task_history enforced).
 */
export async function approveAssistantActions(messageId: string): Promise<string[]> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: msg, error: fErr } = await supabase
    .from("ai_messages")
    .select("*")
    .eq("id", messageId)
    .eq("user_id", user.id)
    .single();

  if (fErr || !msg) throw new Error("Message not found.");
  if (msg.action_status !== "pending") {
    throw new Error("These actions have already been handled.");
  }

  const rawActions = Array.isArray(msg.proposed_actions) ? msg.proposed_actions : [];
  const actions: ProposedAction[] = rawActions.map((a) => proposedActionSchema.parse(a));
  const categories = await listCategories();
  const results: string[] = [];

  for (const action of actions) {
    if (action.type === "create_task") {
      const cat = action.categoryName
        ? categories.find((c) => c.name.toLowerCase() === action.categoryName!.toLowerCase())
        : null;
      await createTask({
        title: action.title,
        description: null,
        categoryId: cat?.id ?? null,
        projectId: null,
        parentTaskId: null,
        priority: action.priority,
        dueAt: action.dueAt ?? null,
        estimatedMinutes: action.estimatedMinutes ?? null,
        schedulingType: "flexible",
        scheduledStart: null,
        scheduledEnd: null,
        recurrenceRule: null,
      });
      results.push(`Created task "${action.title}"`);
    } else if (action.type === "complete_task") {
      await completeTask(action.taskId);
      results.push(`Completed "${action.taskTitle}"`);
    } else if (action.type === "defer_task") {
      await deferTask(action.taskId);
      results.push(`Deferred "${action.taskTitle}"`);
    } else if (action.type === "reschedule_task") {
      const { data: existing } = await supabase
        .from("tasks")
        .select("*")
        .eq("id", action.taskId)
        .eq("user_id", user.id)
        .is("deleted_at", null)
        .single();
      if (!existing) throw new Error(`Task "${action.taskTitle}" was not found.`);

      const nextScheduling = action.scheduledStart ? "fixed" : (existing.scheduling_type as "fixed" | "flexible");
      await updateTask(existing.id, {
        title: existing.title,
        description: existing.description,
        categoryId: existing.category_id,
        projectId: existing.project_id,
        parentTaskId: existing.parent_task_id,
        priority: existing.priority as "low" | "normal" | "high" | "urgent",
        dueAt: action.dueAt ?? existing.due_at,
        estimatedMinutes: existing.estimated_minutes,
        schedulingType: nextScheduling,
        scheduledStart: action.scheduledStart ?? existing.scheduled_start,
        scheduledEnd: action.scheduledEnd ?? existing.scheduled_end,
        recurrenceRule: null,
      });
      results.push(`Rescheduled "${action.taskTitle}"`);
    } else if (action.type === "capture_inbox") {
      await captureInboxItem(action.content);
      results.push("Captured to Inbox");
    } else if (action.type === "create_note") {
      const { error: nErr } = await supabase.from("notes").insert({
        user_id: user.id,
        title: action.title ?? null,
        content: action.content,
        note_type: action.noteType,
        origin: "ai",
      });
      if (nErr) throw new Error(`Failed to save note: ${nErr.message}`);
      results.push(`Saved ${action.noteType}`);
    } else if (action.type === "create_reminder") {
      await createReminder({
        title: action.title,
        remindAt: new Date(action.remindAt).toISOString(),
        reminderType: action.reminderType,
        taskId: action.taskId ?? null,
        eventId: null,
      });
      results.push(`Scheduled reminder "${action.title}"`);
    } else if (action.type === "create_goal") {
      await createGoal({
        title: action.title,
        description: action.description ?? null,
        categoryId: null,
        status: "active",
        targetDate: action.targetDate ?? null,
      });
      results.push(`Created goal "${action.title}"`);
    } else if (action.type === "create_event") {
      await createEvent({
        title: action.title,
        description: null,
        location: action.location ?? null,
        startAt: new Date(action.startAt).toISOString(),
        endAt: new Date(action.endAt).toISOString(),
        isAllDay: false,
        categoryId: null,
      });
      results.push(`Scheduled event "${action.title}"`);
    }
  }

  await supabase
    .from("ai_messages")
    .update({ action_status: "approved" })
    .eq("id", messageId)
    .eq("user_id", user.id);

  return results;
}

export async function rejectAssistantActions(messageId: string): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();

  const { error } = await supabase
    .from("ai_messages")
    .update({ action_status: "rejected" })
    .eq("id", messageId)
    .eq("user_id", user.id)
    .eq("action_status", "pending");

  if (error) throw new Error(`Failed to dismiss actions: ${error.message}`);
}
