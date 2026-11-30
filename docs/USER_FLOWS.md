# Personal OS — User Flows

These flows should be implemented before advanced AI capabilities.

## Flow A — First-time setup

```mermaid
flowchart TD
  A[Open application] --> B[Create account]
  B --> C[Set timezone and preferences]
  C --> D[Choose life categories]
  D --> E[Set typical availability]
  E --> F[Add existing responsibilities]
  F --> G[AI organizes initial information]
  G --> H[Generate first daily plan]
  H --> I[Dashboard]
```

Setup must be short. Do not force users to enter every goal, habit and responsibility before using the app.

## Flow B — Universal inbox

```mermaid
flowchart TD
  A[User captures information] --> B[Save to inbox]
  B --> C[AI analyzes content]
  C --> D{Identify type}
  D -->|Task| T[Create task suggestion]
  D -->|Event| E[Create event suggestion]
  D -->|Note| N[Create note suggestion]
  D -->|Idea| I[Create idea suggestion]
  D -->|Goal| G[Create goal suggestion]
  T & E & N & I & G --> M[Check missing information]
  M --> R[Review and confirm]
  R --> S[Save structured record]
  S --> U[Update relevant dashboard]
```

Example: *"I need to renew my subscription next Friday and contact someone about the project."* → two items: a task with a deadline, and a follow-up task with missing details. Ask for clarification only where necessary.

**Never lose the original text.** Store it on the inbox record so the user can see what the AI interpreted.

## Flow C — Automatic daily planning

```mermaid
flowchart TD
  A[New day / morning review] --> B[Retrieve outstanding tasks]
  B --> C[Retrieve upcoming events]
  C --> D[Check deadlines and reminders]
  D --> E[Retrieve recurring tasks]
  E --> F[Review yesterday's unfinished tasks]
  F --> G[Calculate available time]
  G --> H[AI ranks and schedules activities]
  H --> I[Generate daily plan]
  I --> J[User reviews and edits]
  J --> K[Confirm plan]
  K --> L[Today dashboard]
  L --> M[Complete / defer / reschedule]
  M --> N[Update task history]
```

The plan is regenerated intelligently on significant changes, but must not constantly rearrange itself while the user is working.

## Flow D — Completing and carrying forward tasks

```mermaid
flowchart TD
  A[Task appears in daily plan] --> B[User starts task]
  B --> C{Outcome}
  C -->|Completed| D[Mark completed]
  C -->|Not completed| E[Choose defer or reschedule]
  C -->|No longer needed| F[Cancel task]
  E --> G[Return task to planning pool]
  D --> H[Update progress]
  G --> I[Reconsider in next plan]
  F & H & I --> J[Update daily summary]
```

**Never automatically mark a task completed just because its scheduled time has passed.**

## Flow E — AI assistant actions

The assistant uses controlled application functions, never arbitrary database commands.

Example: *"Move my Python learning session to tomorrow."*
1. AI identifies the relevant task.
2. Checks whether there are multiple matching tasks.
3. Checks tomorrow's available time.
4. Suggests a new time.
5. User approves or edits.
6. Application updates the task.
7. Reminder is adjusted.
