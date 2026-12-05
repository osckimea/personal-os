"use client";

import { useState, useTransition } from "react";
import {
  Check,
  Flame,
  Loader2,
  Plus,
  Repeat,
  Target,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/page";
import { last7DateKeys } from "@/lib/habits";
import { cn } from "@/lib/utils";
import type { CategoryRow } from "@/services/categories";
import type { GoalWithMilestones } from "@/services/goals";
import type { HabitWithStats, WeeklySummary } from "@/services/habits";
import {
  createGoalAction,
  createHabitAction,
  createMilestoneAction,
  deleteGoalAction,
  deleteHabitAction,
  deleteMilestoneAction,
  saveWeeklyReflectionAction,
  toggleHabitLogAction,
  toggleMilestoneAction,
} from "../actions";
import type { HabitCadence } from "../schemas";

type Props = {
  goals: GoalWithMilestones[];
  habits: HabitWithStats[];
  weeklySummary: WeeklySummary;
  categories: CategoryRow[];
  todayKey: string;
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30";

function shortDayLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

export function GoalsWorkspace({ goals, habits, weeklySummary, categories, todayKey }: Props) {
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalDesc, setGoalDesc] = useState("");
  const [goalTargetDate, setGoalTargetDate] = useState("");
  const [goalCatId, setGoalCatId] = useState("");

  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  const [habitDialogOpen, setHabitDialogOpen] = useState(false);
  const [habitTitle, setHabitTitle] = useState("");
  const [habitCadence, setHabitCadence] = useState<HabitCadence>("daily");
  const [habitCatId, setHabitCatId] = useState("");
  const [habitGoalId, setHabitGoalId] = useState("");

  const [wins, setWins] = useState("");
  const [challenges, setChallenges] = useState("");
  const [nextFocus, setNextFocus] = useState("");

  const [pending, startTransition] = useTransition();
  const days = last7DateKeys(todayKey);
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  function handleCreateGoal(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createGoalAction({
        title: goalTitle,
        description: goalDesc.trim() || null,
        categoryId: goalCatId || null,
        status: "active",
        targetDate: goalTargetDate || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setGoalTitle("");
      setGoalDesc("");
      setGoalTargetDate("");
      setGoalCatId("");
      setGoalDialogOpen(false);
      toast.success("Goal created.");
    });
  }

  function handleAddMilestone(goalId: string, e: React.FormEvent) {
    e.preventDefault();
    const text = (milestoneInputs[goalId] ?? "").trim();
    if (!text) return;
    startTransition(async () => {
      const res = await createMilestoneAction(goalId, text);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setMilestoneInputs((prev) => ({ ...prev, [goalId]: "" }));
    });
  }

  function handleCreateHabit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createHabitAction({
        title: habitTitle,
        categoryId: habitCatId || null,
        goalId: habitGoalId || null,
        cadence: habitCadence,
        targetPerWeek: habitCadence === "weekdays" ? 5 : 7,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setHabitTitle("");
      setHabitCatId("");
      setHabitGoalId("");
      setHabitDialogOpen(false);
      toast.success("Habit created.");
    });
  }

  function handleSaveReflection(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveWeeklyReflectionAction({
        weekOf: weeklySummary.weekStart,
        wins,
        challenges,
        nextFocus,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setWins("");
      setChallenges("");
      setNextFocus("");
      if (res.message) toast.success(res.message);
    });
  }

  return (
    <div className="grid gap-6">
      <Tabs defaultValue="goals">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList>
            <TabsTrigger value="goals">Goals ({goals.length})</TabsTrigger>
            <TabsTrigger value="habits">Habits ({habits.length})</TabsTrigger>
            <TabsTrigger value="review">Weekly review</TabsTrigger>
          </TabsList>

          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setHabitDialogOpen(true)}>
              <Plus className="size-4" aria-hidden />
              New habit
            </Button>
            <Button size="sm" onClick={() => setGoalDialogOpen(true)}>
              <Plus className="size-4" aria-hidden />
              New goal
            </Button>
          </div>
        </div>

        <TabsContent value="goals" className="mt-4">
          {goals.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No goals yet"
              description="Define long-term outcomes and break them into clear milestones."
            >
              <Button size="sm" onClick={() => setGoalDialogOpen(true)}>
                <Plus className="size-4" aria-hidden />
                Create your first goal
              </Button>
            </EmptyState>
          ) : (
            <div className="grid gap-4">
              {goals.map((g) => {
                const done = g.milestones.filter((m) => Boolean(m.completed_at)).length;
                const total = g.milestones.length;
                const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                const cat = g.category_id ? categoryById.get(g.category_id) : null;

                return (
                  <Card key={g.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="text-base">{g.title}</CardTitle>
                            <Badge variant="secondary" className="capitalize">
                              {g.status}
                            </Badge>
                          </div>
                          {g.description ? (
                            <CardDescription className="mt-1">{g.description}</CardDescription>
                          ) : null}
                        </div>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Delete goal ${g.title}`}
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await deleteGoalAction(g.id);
                              if (!res.ok) toast.error(res.error);
                              else toast.success("Goal deleted.");
                            })
                          }
                        >
                          <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                        </Button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        {cat ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: cat.color ?? "#6366f1" }}
                              aria-hidden
                            />
                            {cat.name}
                          </span>
                        ) : null}
                        {g.target_date ? <span>Target: {g.target_date}</span> : null}
                        <span>
                          {done}/{total} milestones ({pct}%)
                        </span>
                      </div>
                    </CardHeader>

                    <CardContent className="grid gap-3">
                      {total > 0 ? (
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      ) : null}

                      {g.milestones.length > 0 ? (
                        <ul className="grid gap-1.5">
                          {g.milestones.map((m) => {
                            const isDone = Boolean(m.completed_at);
                            return (
                              <li key={m.id} className="flex items-center gap-2 rounded-md border px-2.5 py-2 text-sm">
                                <Checkbox
                                  checked={isDone}
                                  disabled={pending}
                                  aria-label={`Toggle milestone ${m.title}`}
                                  onCheckedChange={() =>
                                    startTransition(async () => {
                                      const res = await toggleMilestoneAction(m.id, isDone);
                                      if (!res.ok) toast.error(res.error);
                                    })
                                  }
                                />
                                <span className={cn("flex-1", isDone && "line-through text-muted-foreground")}>
                                  {m.title}
                                </span>
                                <Button
                                  size="icon-xs"
                                  variant="ghost"
                                  aria-label={`Delete milestone ${m.title}`}
                                  disabled={pending}
                                  onClick={() =>
                                    startTransition(async () => {
                                      const res = await deleteMilestoneAction(m.id);
                                      if (!res.ok) toast.error(res.error);
                                    })
                                  }
                                >
                                  <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                                </Button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}

                      <form onSubmit={(e) => handleAddMilestone(g.id, e)} className="flex gap-2">
                        <Input
                          value={milestoneInputs[g.id] ?? ""}
                          onChange={(e) =>
                            setMilestoneInputs((prev) => ({ ...prev, [g.id]: e.target.value }))
                          }
                          placeholder="Add a milestone…"
                          aria-label={`New milestone for ${g.title}`}
                          disabled={pending}
                        />
                        <Button
                          type="submit"
                          size="sm"
                          variant="secondary"
                          disabled={pending || !(milestoneInputs[g.id] ?? "").trim()}
                        >
                          Add
                        </Button>
                      </form>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="habits" className="mt-4">
          {habits.length === 0 ? (
            <EmptyState
              icon={Repeat}
              title="No habits yet"
              description="Track daily or weekly routines and watch your consistency build."
            >
              <Button size="sm" onClick={() => setHabitDialogOpen(true)}>
                <Plus className="size-4" aria-hidden />
                Create your first habit
              </Button>
            </EmptyState>
          ) : (
            <div className="grid gap-3">
              {habits.map((h) => (
                <Card key={h.id} className="py-4">
                  <CardContent className="grid gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{h.title}</span>
                        <Badge variant="secondary" className="gap-1 text-xs">
                          <Flame className="size-3 text-amber-500" aria-hidden />
                          {h.stats.currentStreak}d streak
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {h.stats.completionRate30d}% (30d)
                        </span>
                      </div>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Delete habit ${h.title}`}
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await deleteHabitAction(h.id);
                            if (!res.ok) toast.error(res.error);
                            else toast.success("Habit removed.");
                          })
                        }
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                      </Button>
                    </div>

                    <div className="grid grid-cols-7 gap-1.5">
                      {days.map((d) => {
                        const isDone = h.stats.statusByDate[d] === "done";
                        const isToday = d === todayKey;
                        return (
                          <button
                            key={d}
                            type="button"
                            disabled={pending}
                            aria-label={`${h.title} on ${d}${isToday ? " (today)" : ""}`}
                            aria-pressed={isDone}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await toggleHabitLogAction(h.id, d, isDone ? "clear" : "done");
                                if (!res.ok) toast.error(res.error);
                              })
                            }
                            className={cn(
                              "flex flex-col items-center justify-center gap-1 rounded-md border py-2 text-xs transition-colors",
                              isDone
                                ? "border-primary bg-primary text-primary-foreground"
                                : "hover:bg-accent",
                              isToday && !isDone && "border-primary/50",
                            )}
                          >
                            <span className="text-[10px] opacity-80">{shortDayLabel(d)}</span>
                            <span className="flex size-4 items-center justify-center">
                              {isDone ? <Check className="size-3.5" aria-hidden /> : d.slice(8)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="review" className="mt-4 grid gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="py-4">
              <CardContent className="grid gap-1">
                <span className="text-xs text-muted-foreground">Tasks completed (7d)</span>
                <span className="text-2xl font-semibold">{weeklySummary.tasksCompleted}</span>
              </CardContent>
            </Card>
            <Card className="py-4">
              <CardContent className="grid gap-1">
                <span className="text-xs text-muted-foreground">Habit check-ins (7d)</span>
                <span className="text-2xl font-semibold">{weeklySummary.habitCheckIns}</span>
              </CardContent>
            </Card>
            <Card className="py-4">
              <CardContent className="grid gap-1">
                <span className="text-xs text-muted-foreground">Milestones hit (7d)</span>
                <span className="text-2xl font-semibold">{weeklySummary.milestonesAchieved}</span>
              </CardContent>
            </Card>
            <Card className="py-4">
              <CardContent className="grid gap-1">
                <span className="text-xs text-muted-foreground">Overdue / Deferred</span>
                <span className="text-2xl font-semibold">
                  {weeklySummary.overdueCount} / {weeklySummary.deferredCount}
                </span>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Weekly reflection ({weeklySummary.weekStart} – {weeklySummary.weekEnd})
              </CardTitle>
              <CardDescription>
                Saved to your Knowledge library so you can search and revisit it anytime.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveReflection} className="grid gap-4">
                <div className="grid gap-1.5">
                  <Label htmlFor="ref-wins">What went well this week?</Label>
                  <Textarea
                    id="ref-wins"
                    value={wins}
                    onChange={(e) => setWins(e.target.value)}
                    rows={3}
                    required
                    placeholder="Key wins, completed responsibilities, moments of focus…"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ref-challenges">What got in the way? (optional)</Label>
                  <Textarea
                    id="ref-challenges"
                    value={challenges}
                    onChange={(e) => setChallenges(e.target.value)}
                    rows={2}
                    placeholder="Bottlenecks, deferred tasks, or over-scheduled days…"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ref-next">Main focus for next week (optional)</Label>
                  <Textarea
                    id="ref-next"
                    value={nextFocus}
                    onChange={(e) => setNextFocus(e.target.value)}
                    rows={2}
                    placeholder="1–3 things that would make next week a success…"
                  />
                </div>
                <div>
                  <Button type="submit" disabled={pending || !wins.trim()}>
                    {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
                    Save weekly reflection
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={goalDialogOpen} onOpenChange={setGoalDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New goal</DialogTitle>
            <DialogDescription>Set a long-term outcome you want to make steady progress on.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateGoal} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="goal-title">Title</Label>
              <Input
                id="goal-title"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="e.g. Run a half-marathon, Build emergency fund"
                required
                autoFocus
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="goal-desc">Why it matters (optional)</Label>
              <Textarea
                id="goal-desc"
                value={goalDesc}
                onChange={(e) => setGoalDesc(e.target.value)}
                rows={2}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="goal-category">Category</Label>
                <select
                  id="goal-category"
                  value={goalCatId}
                  onChange={(e) => setGoalCatId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">None</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="goal-date">Target date</Label>
                <Input
                  id="goal-date"
                  type="date"
                  value={goalTargetDate}
                  onChange={(e) => setGoalTargetDate(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGoalDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                Create goal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={habitDialogOpen} onOpenChange={setHabitDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New habit</DialogTitle>
            <DialogDescription>Build a repeatable routine with daily check-ins.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateHabit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="habit-title">Habit</Label>
              <Input
                id="habit-title"
                value={habitTitle}
                onChange={(e) => setHabitTitle(e.target.value)}
                placeholder="e.g. 20 minutes reading, Morning walk"
                required
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="habit-cadence">Cadence</Label>
                <select
                  id="habit-cadence"
                  value={habitCadence}
                  onChange={(e) => setHabitCadence(e.target.value as HabitCadence)}
                  className={selectClass}
                >
                  <option value="daily">Daily</option>
                  <option value="weekdays">Weekdays</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="habit-category">Category</Label>
                <select
                  id="habit-category"
                  value={habitCatId}
                  onChange={(e) => setHabitCatId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">None</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {goals.length > 0 ? (
              <div className="grid gap-1.5">
                <Label htmlFor="habit-goal">Linked goal (optional)</Label>
                <select
                  id="habit-goal"
                  value={habitGoalId}
                  onChange={(e) => setHabitGoalId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">None</option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setHabitDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                Create habit
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
