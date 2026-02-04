# Lingora

Daily vocabulary-focused language learning web app (starting with Serbian <-> Hungarian).

## Tech stack
- Next.js (App Router)
- Supabase (Postgres + Auth)
- Vercel deployment target

## Getting started
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy env file and fill values:
   ```bash
   cp .env.example .env.local
   ```
   Required values:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL` (defaults to `http://localhost:3000`)
   - `LINGORA_ALLOWED_ORIGINS` (comma-separated origins allowed for POST APIs)
3. Run dev server:
   ```bash
   npm run dev
   ```

## Supabase key visibility
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are public and visible in browser code by design.
- `SUPABASE_SERVICE_ROLE_KEY` must stay server-only and is only used in server modules/routes.
- Never prefix service-role secrets with `NEXT_PUBLIC_`.

## Useful commands
- `npm run dev` - start local dev server
- `npm run build` - production build check
- `npm run lint` - lint project
- `npm run typecheck` - TypeScript check
- `npm run test` - run unit and integration-focused API tests

## Database
- Schema: `supabase/schema.sql`
- Seed: `supabase/seed.sql`

Load both in Supabase SQL editor for initial setup.
Re-run `supabase/schema.sql` after updates to apply RPC functions used for transactional lesson/review writes.
To grant admin access, insert a role row after user signup:
```sql
insert into user_roles (user_id, role) values ('<auth_user_uuid>', 'admin');
```

## Current status
Foundation is scaffolded with:
- Bubbly, responsive UI shell and core pages
- Auth middleware + Supabase login/signout
- Role-protected admin console with metrics and DB health
- Secured API routes (auth checks, origin checks, payload validation)
- Supabase client utilities, roles table, and RLS foundation
- Progress analytics page (`/progress`) with 7/30-day and weak-word summary
- Weak words drill mode (`/drill/weak-words`) with focused retry sessions
- Basic structured telemetry in API routes (request IDs + event/error logs)

## Admin import pipeline
Use `/admin/import` to submit JSON payloads that upsert:
- `vocab_items` (source and target lemmas)
- `translations` (pair mappings)
- `lesson_words` (optional lesson assignment)

Example payload:
```json
{
  "source_code": "sr",
  "target_code": "hu",
  "lesson_title": "Everyday Basics",
  "unit": 1,
  "order_index": 1,
  "lesson_word_weight": 1,
  "assign_to_lesson": true,
  "entries": [
    {
      "source_lemma": "grad",
      "target_lemma": "varos",
      "pos": "noun",
      "frequency_rank": 220,
      "quality_status": "reviewed"
    }
  ]
}
```

## Admin lesson split tools
Use `/admin/lessons` to split one large lesson into equal parts.

Example payload:
```json
{
  "source_lesson_id": "e6a832ce-f2b2-4358-8eb1-5ad01231be6c",
  "words_per_lesson": 20,
  "title_prefix": "Core 100",
  "unit": 1,
  "order_start": 2,
  "lesson_word_weight": 1,
  "remove_source_mappings": true
}
```

## Content quality pass tools
- Open `/admin/content` to audit:
  - missing translations
  - missing example sentences
  - lesson size balance (empty/small/large/balanced)
- Optional SQL helpers: `assets/content-audit.sql`

## Verification checklist
Run this checklist before merging changes to learning flow:
1. `npm run lint && npm run typecheck && npm run test`
2. Start a lesson in `/learn`, submit answers, and confirm:
   - streak/XP updates in `/dashboard`
   - session cannot be resubmitted
3. Open `/review`, submit review answers, and confirm:
   - due queue updates
   - dashboard XP reflects review rewards

## Vercel deployment checklist
1. Set Vercel env vars (Preview + Production):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_APP_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `LINGORA_ALLOWED_ORIGINS` (comma-separated allowed origins)
2. Apply `supabase/schema.sql` in the production Supabase project.
3. Run local quality gate: `npm run lint && npm run typecheck && npm run test && npm run build`.
4. Optional bundle check after build:
   ```bash
   rg -n "SUPABASE_SERVICE_ROLE_KEY|supabaseServiceRoleKey" .next -S
   ```
5. Deploy on Vercel and run smoke checks for `/learn`, `/review`, and `/admin`.
