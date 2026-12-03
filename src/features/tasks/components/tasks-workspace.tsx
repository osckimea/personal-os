"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Calendar,
  CheckSquare,
  Clock,
  ClockArrowUp,
  FolderKanban,
  ListChecks,
  Pencil,
  Plus,
  Repeat,
  Search,
  Tags,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/page";
import { formatShortDue } from "@/lib/dates";
import { formatRecurrence, parseRecurrenceRule } from "@/lib/recurrence";
import { cn } from "@/lib/utils";
import type { CategoryRow } from "@/services/categories";
import type { ProjectWithStats } from "@/services/projects";
import type { TaskWithSubtasks } from "@/services/tasks";
import {
  deferTaskAction,
  deleteProjectAction,
  deleteTaskAction,
  restoreTaskAction,
  toggleTaskCompleteAction,
} from "../actions";
import { CategoriesDialog } from "./categories-dialog";
import { ProjectFormDialog } from "./project-form-dialog";
import { TaskDetailSheet } from "./task-detail-sheet";
import { TaskFormDialog } from "./task-form-dialog";

type Props = {
  tasks: TaskWithSubtasks[];
  projects: ProjectWithStats[];
  categories: CategoryRow[];
  timezone: string;
};

type StatusFilter = "active" | "deferred" | "completed" | "all";

const PRIORITY_STYLE: Record<string, string> = {
  urgent: "border-destructive/40 bg-destructive/10 text-destructive",
  high: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  normal: "",
  low: "text-muted-foreground",
};

const selectClass =
  "h-8 rounded-md border border-input bg-transparent px-2.5 text-xs shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-input/30";

export function TasksWorkspace({ tasks, projects, categories, timezone }: Props) {
  const [tab, setTab] = useState("tasks");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithSubtasks | null>(null);
  const [defaultProjectId, setDefaultProjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectWithStats | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) ?? null : null),
    [selectedTaskId, tasks],
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter === "active" && !["inbox", "pending", "in_progress", "waiting"].includes(t.status)) {
        return false;
      }
      if (statusFilter === "deferred" && t.status !== "deferred") return false;
      if (statusFilter === "completed" && t.status !== "completed") return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      if (categoryFilter !== "all" && t.category_id !== categoryFilter) return false;
      if (projectFilter !== "all" && t.project_id !== projectFilter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !(t.description ?? "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, statusFilter, priorityFilter, categoryFilter, projectFilter, search]);

  const activeCount = tasks.filter((t) => ["inbox", "pending", "in_progress", "waiting"].includes(t.status)).length;
  const deferredCount = tasks.filter((t) => t.status === "deferred").length;
  const completedCount = tasks.filter((t) => t.status === "completed").length;

  function openNewTask(projId?: string | null) {
    setEditingTask(null);
    setDefaultProjectId(projId ?? null);
    setTaskDialogOpen(true);
  }

  function openEditTask(t: TaskWithSubtasks) {
    setEditingTask(t);
    setDefaultProjectId(null);
    setTaskDialogOpen(true);
  }

  function handleToggleComplete(t: TaskWithSubtasks) {
    const isCompleted = t.status === "completed";
    setPendingId(t.id);
    startTransition(async () => {
      const res = await toggleTaskCompleteAction(t.id, isCompleted);
      setPendingId(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleDefer(id: string) {
    setPendingId(id);
    startTransition(async () => {
      const res = await deferTaskAction(id);
      setPendingId(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleDeleteTask(id: string) {
    setPendingId(id);
    startTransition(async () => {
      const res = await deleteTaskAction(id);
      setPendingId(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Task deleted.", {
        action: {
          label: "Undo",
          onClick: () => {
            void restoreTaskAction(id);
          },
        },
      });
    });
  }

  function handleDeleteProject(id: string) {
    setPendingId(id);
    startTransition(async () => {
      const res = await deleteProjectAction(id);
      setPendingId(null);
      if (!res.ok) toast.error(res.error);
      else toast.success("Project deleted.");
    });
  }

  const nowMs = new Date().getTime();

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="tasks">Tasks ({activeCount})</TabsTrigger>
            <TabsTrigger value="projects">Projects ({projects.length})</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setCategoriesOpen(true)}>
            <Tags className="size-4" aria-hidden />
            Categories
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setEditingProject(null);
              setProjectDialogOpen(true);
            }}
          >
            <FolderKanban className="size-4" aria-hidden />
            New project
          </Button>
          <Button size="sm" onClick={() => openNewTask()}>
            <Plus className="size-4" aria-hidden />
            New task
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsContent value="tasks" className="mt-0 grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ["active", `Active (${activeCount})`],
                  ["deferred", `Deferred (${deferredCount})`],
                  ["completed", `Completed (${completedCount})`],
                  ["all", `All (${tasks.length})`],
                ] as const
              ).map(([val, label]) => (
                <Button
                  key={val}
                  size="xs"
                  variant={statusFilter === val ? "default" : "outline"}
                  onClick={() => setStatusFilter(val)}
                >
                  {label}
                </Button>
              ))}
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 size-3.5 text-muted-foreground" aria-hidden />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter tasks…"
                  aria-label="Filter tasks"
                  className="h-8 w-40 pl-8 text-xs sm:w-48"
                />
              </div>

              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className={selectClass}
              >
                <option value="all">All priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>

              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className={selectClass}
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              {projects.length > 0 ? (
                <select
                  aria-label="Filter by project"
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className={selectClass}
                >
                  <option value="all">All projects</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title={tasks.length === 0 ? "No tasks yet" : "No matching tasks"}
              description={
                tasks.length === 0
                  ? "Create your first task or convert something from your Inbox."
                  : "Try adjusting your filters."
              }
            >
              {tasks.length === 0 ? (
                <Button size="sm" onClick={() => openNewTask()}>
                  <Plus className="size-4" aria-hidden />
                  Add your first task
                </Button>
              ) : null}
            </EmptyState>
          ) : (
            <ul className="grid gap-2">
              {filteredTasks.map((t) => {
                const isCompleted = t.status === "completed";
                const category = t.category_id ? categoryById.get(t.category_id) : null;
                const project = t.project_id ? projectById.get(t.project_id) : null;
                const recurrence = parseRecurrenceRule(t.recurrence_rule);
                const overdue =
                  !isCompleted && t.due_at ? new Date(t.due_at).getTime() < nowMs : false;
                const subTotal = t.subtasks.length;
                const subDone = t.subtasks.filter((s) => s.status === "completed").length;
                const busy = pendingId === t.id;

                return (
                  <li
                    key={t.id}
                    className="group flex items-start gap-3 rounded-lg border bg-card p-3 transition-colors hover:border-foreground/20"
                  >
                    <Checkbox
                      checked={isCompleted}
                      disabled={busy}
                      aria-label={isCompleted ? `Reopen ${t.title}` : `Complete ${t.title}`}
                      onCheckedChange={() => handleToggleComplete(t)}
                      className="mt-0.5"
                    />

                    <button
                      type="button"
                      onClick={() => setSelectedTaskId(t.id)}
                      className="min-w-0 flex-1 text-left outline-none focus-visible:underline"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "text-sm font-medium",
                            isCompleted && "line-through text-muted-foreground",
                          )}
                        >
                          {t.title}
                        </span>
                        {t.priority !== "normal" ? (
                          <Badge variant="outline" className={cn("text-[10px] capitalize", PRIORITY_STYLE[t.priority])}>
                            {t.priority}
                          </Badge>
                        ) : null}
                        {t.status === "deferred" ? (
                          <Badge variant="secondary" className="text-[10px]">
                            Deferred
                          </Badge>
                        ) : null}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {category ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: category.color ?? "#6366f1" }}
                              aria-hidden
                            />
                            {category.name}
                          </span>
                        ) : null}
                        {project ? (
                          <span className="inline-flex items-center gap-1">
                            <FolderKanban className="size-3" aria-hidden />
                            {project.name}
                          </span>
                        ) : null}
                        {t.due_at ? (
                          <span className={cn("inline-flex items-center gap-1", overdue && "font-medium text-destructive")}>
                            <Calendar className="size-3" aria-hidden />
                            {overdue ? "Overdue · " : ""}
                            {formatShortDue(t.due_at, timezone)}
                          </span>
                        ) : null}
                        {t.estimated_minutes ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" aria-hidden />
                            {t.estimated_minutes}m
                          </span>
                        ) : null}
                        {recurrence ? (
                          <span className="inline-flex items-center gap-1">
                            <Repeat className="size-3" aria-hidden />
                            {formatRecurrence(recurrence)}
                          </span>
                        ) : null}
                        {subTotal > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <ListChecks className="size-3" aria-hidden />
                            {subDone}/{subTotal}
                          </span>
                        ) : null}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {!isCompleted ? (
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Defer ${t.title}`}
                          disabled={busy}
                          onClick={() => handleDefer(t.id)}
                        >
                          <ClockArrowUp className="size-3.5 text-muted-foreground" aria-hidden />
                        </Button>
                      ) : null}
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Edit ${t.title}`}
                        disabled={busy}
                        onClick={() => openEditTask(t)}
                      >
                        <Pencil className="size-3.5 text-muted-foreground" aria-hidden />
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Delete ${t.title}`}
                        disabled={busy}
                        onClick={() => handleDeleteTask(t.id)}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="projects" className="mt-0">
          {projects.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No projects yet"
              description="Group related tasks into projects to track larger outcomes."
            >
              <Button
                size="sm"
                onClick={() => {
                  setEditingProject(null);
                  setProjectDialogOpen(true);
                }}
              >
                <Plus className="size-4" aria-hidden />
                Create a project
              </Button>
            </EmptyState>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {projects.map((p) => {
                const category = p.category_id ? categoryById.get(p.category_id) : null;
                const pct = p.totalTasks > 0 ? Math.round((p.completedTasks / p.totalTasks) * 100) : 0;
                const busy = pendingId === p.id;

                return (
                  <Card key={p.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <CardTitle className="truncate text-base">{p.name}</CardTitle>
                          {p.description ? (
                            <CardDescription className="mt-1 line-clamp-2">{p.description}</CardDescription>
                          ) : null}
                        </div>
                        <Badge variant="secondary" className="shrink-0 capitalize">
                          {p.status.replace("_", " ")}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                      <div className="grid gap-1">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            {p.completedTasks}/{p.totalTasks} tasks done
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {category ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: category.color ?? "#6366f1" }}
                              aria-hidden
                            />
                            {category.name}
                          </span>
                        ) : null}
                        {p.target_date ? <span>Target: {p.target_date}</span> : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            setProjectFilter(p.id);
                            setStatusFilter("all");
                            setTab("tasks");
                          }}
                        >
                          View tasks
                        </Button>
                        <Button size="xs" variant="outline" onClick={() => openNewTask(p.id)}>
                          <Plus className="size-3.5" aria-hidden />
                          Add task
                        </Button>
                        <div className="ml-auto flex gap-1">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Edit ${p.name}`}
                            disabled={busy}
                            onClick={() => {
                              setEditingProject(p);
                              setProjectDialogOpen(true);
                            }}
                          >
                            <Pencil className="size-3.5 text-muted-foreground" aria-hidden />
                          </Button>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Delete ${p.name}`}
                            disabled={busy}
                            onClick={() => handleDeleteProject(p.id)}
                          >
                            <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {taskDialogOpen ? (
        <TaskFormDialog
          key={editingTask?.id ?? `new-${defaultProjectId ?? "none"}`}
          open={taskDialogOpen}
          onOpenChange={setTaskDialogOpen}
          categories={categories}
          projects={projects}
          task={editingTask}
          defaultProjectId={defaultProjectId}
        />
      ) : null}

      <TaskDetailSheet
        task={selectedTask}
        open={Boolean(selectedTask)}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
        categories={categories}
        projects={projects}
        timezone={timezone}
        onEdit={openEditTask}
      />

      {projectDialogOpen ? (
        <ProjectFormDialog
          key={editingProject?.id ?? "new-project"}
          open={projectDialogOpen}
          onOpenChange={setProjectDialogOpen}
          categories={categories}
          project={editingProject}
        />
      ) : null}

      <CategoriesDialog
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        categories={categories}
      />
    </div>
  );
}
