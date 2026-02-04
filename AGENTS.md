# Repository Guidelines

## Project Snapshot
Lingora is a Next.js + Supabase language-learning web app focused on Serbian <-> Hungarian vocabulary. It currently supports authenticated learning sessions, streak/XP tracking, review scheduling, and admin tooling for content operations.

## Architecture and Module Organization
- `app/`: App Router pages and API routes (`/learn`, `/review`, `/dashboard`, `/admin/*`, `/api/*`).
- `components/`: reusable UI modules (lesson launcher, review session, admin forms).
- `lib/`: domain services and security utilities (`authz`, `srs`, `dates`, `lessons`, `review`, content import/split/audit).
- `supabase/`: schema and seed SQL.
- `assets/`: operational SQL helpers and import payload files.
- `tests/`: Vitest unit/integration-style route tests.

Keep route handlers thin; move business logic into `lib/` for maintainability.

## What Has Been Achieved
- Secure authn/authz with Supabase session checks and admin role enforcement.
- Protected app routes through proxy middleware.
- Lesson session flow with server-side grading, streak updates, XP updates, and SRS progression.
- Interactive review flow with due-item retrieval and submit persistence.
- Admin import pipeline (JSON) writing `vocab_items`, `translations`, and optional `lesson_words`.
- Admin lesson split tool for balancing large lessons into smaller parts.
- Admin content audit page/API for missing translations/examples and lesson balance health.
- 100-word Serbian-Hungarian import payload in `assets/import-100-words-sr-hu.json`.

## Security Requirements (Mandatory)
- Never trust client identity headers; always use Supabase auth context.
- Enforce server-side authorization (`requireUser`/`requireAdmin`) on protected APIs/pages.
- Keep service-role key server-only.
- Validate all external payloads with Zod.
- Enforce trusted-origin checks on state-changing routes.
- Maintain RLS policies for user-owned data tables.

## Verification and Quality Gate
Before merging:
- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run build`

Current status: these checks pass on the repository.

## Maintainability Notes
- Prefer domain helpers over duplicated route logic.
- Add tests for every new persistence path (happy path + failure path).
- For multi-table update flows (lesson/review submit), favor transactional approaches (RPC or SQL functions) when expanding complexity to avoid partial-write risk.

## Next Priorities
1. Continue content quality pass (translation/example completeness).
2. Add configurable lesson-generation settings (session size + new/review mix).
3. Add browser-level e2e smoke coverage for full user flow confidence.
