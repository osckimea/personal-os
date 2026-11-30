# Personal OS — Product Requirements Document (v1.0)

**Product type:** AI-powered personal productivity and life-management web application
**Primary objective:** Reduce decision fatigue, mental clutter and forgotten responsibilities through intelligent daily planning.

> The app maintains a complete picture of your responsibilities in the background and automatically prepares a manageable daily plan in the foreground.

## 1. Product vision

### Problem
Responsibilities (to-dos, things to remember, promises, deadlines, appointments, goals, ideas, recurring duties) are scattered across notebooks, calendars, messages and memory. This causes:

- **Decision fatigue** — constantly deciding what to do next.
- **Forgetfulness** — overlooking responsibilities and follow-ups.
- **Mental clutter** — continuously thinking about what needs to be done.

### Solution
An AI-powered personal assistant that:
1. Captures information in one central inbox.
2. Understands and categorizes that information.
3. Maintains a structured database of responsibilities.
4. Automatically prepares a daily plan.
5. Prioritizes activities intelligently.
6. Reminds the user about upcoming commitments.
7. Tracks progress towards longer-term objectives.

### Success statement
The user opens the app in the morning, spends ~5 minutes reviewing the day, and leaves knowing: what needs attention, what is most important, what is scheduled, what can wait, and what to do first.

## 2. Product principles

| Principle | Requirement |
|---|---|
| Reduce friction | Capturing information must be extremely easy. |
| Reduce decisions | AI prepares plans automatically. |
| Prevent forgetting | Responsibilities remain tracked until resolved. |
| Keep things flexible | Plans can change without disrupting the whole system. |
| Avoid overload | Display only relevant information. |
| User control | Users can edit AI-generated information. |
| Maintain context | Tasks, notes, projects and goals can be connected. |
| Reliability | Important reminders must not depend on remembering to open the app. |

## 3. Target users
Single-user personal productivity system. **Not** (initially) a team collaboration platform, social network, corporate PM system, ERP, or a replacement for every calendar/notes app. Resist adding those until the core works reliably.

## 4. Functional requirements

P0 = first release · P1 = next stage · P2 = advanced

| Module | Requirements | Priority |
|---|---|---|
| Daily dashboard | Overview, priorities, upcoming commitments | P0 |
| Daily planner | Automatic plan generation and editing | P0 |
| Task management | Create, edit, complete, defer, delete tasks | P0 |
| Brain inbox | Capture any information in one place | P0 |
| AI categorization | Recognize tasks, events, notes, ideas | P0 |
| Task breakdown | Generate actionable subtasks | P0 |
| Prioritization | Rank tasks using importance and urgency | P0 |
| Reminders | Deadlines, overdue and follow-up reminders | P0 |
| Recurring tasks | Daily, weekly, monthly repetition | P0 |
| Flexible scheduling | Mix fixed appointments and flexible tasks | P0 |
| Projects | Group related tasks | P1 |
| Goals | Goals and milestones | P1 |
| Habits | Habit tracking and history | P1 |
| Weekly review | Progress summaries and reflection | P1 |
| Calendar | Calendar view and Google Calendar integration | P1 |
| Notes | Notes, ideas and reference library | P1 |
| Search | Search all personal information | P1 |
| Proactive AI | Detect neglected responsibilities | P2 |
| Advanced AI actions | Cross-module actions with permissions | P2 |

## 5. Non-functional requirements
- Responsive design (mobile, tablet, desktop).
- Secure authentication; private user data.
- Persistent database storage and backups.
- Reliable scheduled notifications.
- Fast loading and interaction.
- Accessible interface and keyboard navigation.
- Clear handling of AI errors.
- No silent deletion or modification of important user data.
- AI-generated information must be distinguishable from user-confirmed information.

## 6. Navigation

| Section | Contents |
|---|---|
| **Today** (Home) | Daily overview, morning planning, priorities, recommendations |
| **Inbox** | Universal capture, unprocessed information, AI categorization |
| **Tasks & Projects** | Tasks, subtasks, deadlines, recurring activities, projects |
| **Calendar** | Events, fixed commitments, flexible scheduling |
| **Goals & Habits** | Long-term objectives, milestones, routines |
| **Knowledge** | Notes, ideas, saved references, search |
| **AI Assistant** | Available throughout the app via a global command interface |

## 7. Recommended stack

| Layer | Technology |
|---|---|
| Framework | Next.js (App Router) |
| Language | TypeScript |
| Styling / components | Tailwind CSS, shadcn/ui |
| Database / Auth | Supabase PostgreSQL, Supabase Auth |
| AI | Gemini API (behind a replaceable provider interface) |
| Calendar | Google Calendar API |
| Background jobs | Supabase Edge Functions + scheduled jobs |
| Hosting / VCS | Vercel, GitHub |

## 8. Acceptance criteria (MVP)

| Test | Expected result |
|---|---|
| Capture a task | Task is saved successfully |
| Capture an idea | AI identifies it as an idea |
| Capture ambiguous information | AI asks for clarification |
| Create subtasks | Parent-child relationship is maintained |
| Generate daily plan | Tasks are ranked and scheduled |
| Add fixed event | Flexible tasks avoid the event |
| Edit generated plan | User changes are preserved |
| Complete a task | Task history is updated |
| Defer a task | Task returns to planning pool |
| Create recurring task | Next occurrence is generated correctly |
| Set reminder | Notification is scheduled |
| Log out and return | Data remains available |
| Access another user's data | Access is denied |
| Open on mobile | Interface remains usable |

## 9. Success metrics
- Average morning planning time (target: ≤ 5 minutes).
- Number of forgotten deadlines and overdue tasks.
- Percentage of planned tasks completed.
- Number of tasks captured and successfully categorized.
- Number of times the user has to manually reorganize their day.

## 10. Architectural principle
One central source of truth for everything the user needs to remember, plus an intelligent planning layer that turns it into daily action. Don't make the AI the database. Don't make the calendar the task manager. Don't make the dashboard a giant collection of widgets. Keep responsibilities, planning logic and interface separate.
