# Personal OS — AI Planning Engine

The planning engine is the most important technical component. Gemini must **not** decide the whole schedule unconstrained. Use a hybrid approach.

## Pipeline

1. **Data retrieval** — outstanding tasks, deadlines, events, recurring responsibilities, available time.
2. **Deterministic rules** — enforce deadlines, fixed appointments, dependencies and time availability.
3. **AI reasoning** — rank tasks, identify conflicts, interpret context, recommend priorities.
4. **Schedule generation** — fit suitable activities into available time while leaving flexibility.
5. **Save editable plan** — store as a draft; user edits and confirms.

The deterministic layer must be able to produce a valid plan **without** the AI (fallback when the AI is unavailable or returns invalid output). AI output is validated against a schema and against the deterministic constraints before it is accepted.

## Prioritization factors

| Factor | Consideration |
|---|---|
| Deadline | How soon is it due? |
| Importance | How much does completing it matter? |
| Urgency | What happens if it is delayed? |
| Dependencies | Is another task waiting on it? |
| Duration | How much time does it require? |
| Availability | Can it fit into today's schedule? |
| Context | Does it relate to an active goal or project? |
| Age | Has it been repeatedly postponed? |

These produce a ranking, not an unquestionable mathematical truth.

## Fixed vs flexible activities

- **Fixed:** appointments, meetings, events, anything with a required start time.
- **Flexible:** learning, admin, exercise, errands, general responsibilities.

## Scheduling rules

1. Fixed activities cannot be moved without user approval.
2. Flexible tasks can be allocated to available time.
3. Never schedule two tasks simultaneously unless explicitly allowed.
4. Respect task durations and deadlines.
5. Leave unallocated buffer time for the unexpected; never fill every minute.
6. Users can manually override AI suggestions.
7. The task deadline (`due_at`) is kept separate from the suggested scheduled time.
8. A regenerated plan never overwrites a user-edited/confirmed plan without consent (new `generation_version`, user chooses).

## Unfinished tasks

Unfinished tasks return to the planning pool. The system asks:
- Is it still relevant? Still important?
- Does it need a new deadline?
- Should it be broken into smaller steps?
- Is it waiting on someone else?

This keeps the daily plan from becoming an endless accumulated list.

## AI integration rules

- Gemini is called **server-side only**; keys never reach the client.
- Use structured JSON outputs; validate (e.g. Zod) before saving.
- AI acts only through controlled server functions (e.g. `createTask`, `rescheduleTask`) — no raw DB access.
- Consequential actions require user confirmation.
- AI-generated records are flagged (e.g. `ai_metadata`, `source`) so they are distinguishable from user-confirmed data.
- The provider sits behind an interface so it can be replaced.
