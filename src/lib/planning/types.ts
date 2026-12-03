import type { PlanningPreferences } from "./preferences";

export type PlanningTask = {
  id: string;
  title: string;
  priority: "low" | "normal" | "high" | "urgent";
  status: string;
  dueAt: string | null;
  estimatedMinutes: number | null;
  schedulingType: "fixed" | "flexible";
  scheduledStart: string | null;
  scheduledEnd: string | null;
  projectId: string | null;
  deferCount: number;
  hasRecurrence: boolean;
  createdAt: string;
};

export type PlanningEvent = {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  isAllDay: boolean;
};

export type TimeInterval = {
  startMs: number;
  endMs: number;
};

export type FixedBlock = {
  kind: "event" | "task";
  id: string;
  title: string;
  startMs: number;
  endMs: number;
};

export type ScheduleConflict = {
  first: { kind: "event" | "task"; id: string; title: string; startAt: string; endAt: string };
  second: { kind: "event" | "task"; id: string; title: string; startAt: string; endAt: string };
};

export type PlannedItem = {
  taskId: string | null;
  eventId: string | null;
  title: string;
  kind: "event" | "fixed_task" | "flexible_task";
  position: number;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  isPriority: boolean;
  schedulingReason: string;
  origin: "rule";
};

export type PlanMetrics = {
  workWindowMinutes: number;
  fixedMinutes: number;
  availableMinutes: number;
  capacityBudgetMinutes: number;
  scheduledFlexibleMinutes: number;
  unallocatedBufferMinutes: number;
};

export type GeneratedDailyPlan = {
  planDate: string;
  items: PlannedItem[];
  conflicts: ScheduleConflict[];
  unscheduledTaskIds: string[];
  metrics: PlanMetrics;
  summary: string;
};

export type GeneratePlanInput = {
  /** Local calendar date YYYY-MM-DD in `timeZone`. */
  planDate: string;
  timeZone: string;
  now: Date;
  preferences: PlanningPreferences;
  tasks: PlanningTask[];
  events: PlanningEvent[];
};
