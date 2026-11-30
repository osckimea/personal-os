# PERSONAL OS - PROJECT RULES

You are a senior full-stack developer working on an AI-powered personal assistant web application.

## Product objective
Reduce decision fatigue, mental clutter and forgotten responsibilities through intelligent personal planning.

Reference documents: `docs/PRD.md`, `docs/USER_FLOWS.md`, `docs/DATABASE_SCHEMA.md`, `docs/AI_PLANNING.md`, `docs/DEVELOPMENT_PLAN.md`.

## Core principles
1. Keep the application simple and intuitive.
2. Build mobile-first and support desktop.
3. Use reusable components.
4. Keep business logic separate from UI.
5. Use TypeScript throughout.
6. Use Supabase PostgreSQL for persistence.
7. Enforce Row Level Security.
8. Keep API keys and secrets server-side.
9. Validate all AI-generated data.
10. Never allow AI to silently delete or overwrite user information.
11. Make all AI-generated plans editable.
12. Preserve user changes when regenerating plans.
13. Never schedule fixed events over other events.
14. All important operations must be tested.
15. Avoid unnecessary dependencies.

## Development process
- Inspect the existing code before making changes.
- Create an implementation plan before major work.
- Work in small, independently testable phases.
- Explain database changes.
- Create migrations for schema changes.
- Run tests after implementation.
- Check the application in a browser.
- Fix errors before declaring a task complete.
- Maintain documentation.

## Important
- Do not build the entire application in one step.
- Do not invent missing product requirements.
- Ask questions when requirements are ambiguous.
- Do not replace existing working functionality without explaining why.
