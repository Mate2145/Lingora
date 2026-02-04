# Lingora Product + Build Specification

## 1) Product Vision
Lingora is a daily language-learning web app focused on practical vocabulary growth.  
v1 targets Serbian and Hungarian, with both translation directions supported:
- Serbian -> Hungarian
- Hungarian -> Serbian

The system must be expandable to additional languages and language pairs without rewriting core app logic.

## 2) v1 Scope (Locked)
- Platform: Responsive web app (desktop + mobile browser)
- Stack: Next.js (App Router) + Supabase + Vercel
- Auth: Supabase email/password
- Audience: Small invited beta
- Learning mode: Duolingo-style lesson path
- Core loop: Vocabulary lessons + review queue + daily habit mechanics
- Gamification: Streaks, XP, daily goal (no streak freeze in v1)
- Content: Curated 1,000 Serbian-Hungarian vocabulary entries
  - AI-assisted draft generation allowed
  - Manual QA required before publishing

## 3) Architecture
### App and Backend Shape
- Next.js handles UI and API route handlers in one codebase.
- Supabase provides:
  - Postgres data store
  - Auth
  - Row-level security
- Vercel hosts the Next.js app.

### Expansion Strategy
- Language support is data-driven through `languages` and `language_pairs`.
- No Serbian/Hungarian-specific hardcoding in lesson, review, or scoring logic.

## 4) Data Model (Supabase)
- `languages` (`id`, `code`, `name`)
- `language_pairs` (`id`, `source_language_id`, `target_language_id`, `is_active`)
- `vocab_items` (`id`, `language_id`, `lemma`, `pos`, `frequency_rank`)
- `translations` (`id`, `source_vocab_id`, `target_vocab_id`, `pair_id`, `quality_status`)
- `example_sentences` (`id`, `vocab_id`, `text`, `translation_text`)
- `lessons` (`id`, `pair_id`, `unit`, `title`, `order_index`)
- `lesson_words` (`lesson_id`, `vocab_id`, `weight`)
- `user_word_progress` (`user_id`, `vocab_id`, `pair_id`, `ease`, `interval_days`, `next_review_at`, `last_result`)
- `lesson_attempts` (`id`, `user_id`, `lesson_id`, `score`, `xp_earned`, `completed_at`)
- `daily_activity` (`user_id`, `activity_date`, `lessons_completed`, `xp_earned`)
- `streak_state` (`user_id`, `current_streak`, `longest_streak`, `last_active_date`)
- `daily_goals` (`user_id`, `xp_goal`, default `50`)

## 5) Public API Interfaces (v1)
- `POST /api/lessons/:id/start`
  - Returns a 10-question session payload.
- `POST /api/lessons/:id/submit`
  - Grades answers, updates SRS, awards XP, updates daily activity and streak.
- `GET /api/dashboard`
  - Returns streak, daily goal progress, due review count, and next lesson.
- `GET /api/review/next`
  - Returns due review items queue.
- `POST /api/content/import` (admin-only)
  - Imports vocabulary from CSV into staging/QA flow.

## 6) Learning Rules
- Streak day condition: complete at least 1 lesson that day.
- XP:
  - Correct answer: +10
  - Lesson completion bonus: +20
- SRS intervals (initial): 1, 3, 7, 14, 30 days
- Wrong answer resets interval to 1 day.

## 7) UI/UX Design Direction: Modern Stylish Bubbly
### Visual Style
- Theme: Playful pastel
- Brand label: Lingora
- Motion level: Moderate
- Look: soft gradients, rounded cards, bubble/blob background accents, friendly but not childish

### Design Tokens (initial)
- Primary: mint
- Secondary: sky blue
- Accent: coral
- Support accent: soft yellow
- Base neutrals: warm white backgrounds + slate text
- Radius scale: large (`16-24px`) on cards/buttons
- Shadows: soft layered shadows, low contrast

### Typography
- Headings: rounded, expressive sans family
- Body/UI text: clean sans with high readability
- Clear type scale with strong hierarchy for lesson prompts and actions

### Components
- Bubble cards for lessons and stats
- Pill buttons with subtle depth
- XP chip and streak badge
- Progress rings/bars for daily goal
- Path nodes for lesson progression map

### Motion and Accessibility
- Micro-interactions: hover lift, soft spring transitions, staggered entry
- Ambient motion: gentle floating blobs, low amplitude
- Respect `prefers-reduced-motion` and disable nonessential animation
- Keyboard-visible focus styles and WCAG-aware contrast checks

### Responsive Behavior
- Mobile-first stacked dashboard cards
- Desktop split layout for lesson path and right-side progress summary
- Touch-friendly target sizes on mobile

## 8) Pages (v1)
- `/login`
- `/dashboard`
- `/learn`
- `/review`
- `/profile`
- `/admin/import`

## 9) Implementation Phases
1. Foundation: scaffold app, auth, schema, env setup
2. Core learning: lesson session APIs/UI and grading
3. Habit loop: streak, XP, daily goal tracking
4. Content pipeline: CSV import, QA status flow, seed data load
5. Beta hardening: analytics events, error handling, invite flow polish
6. UI system pass: design tokens + reusable bubbly component baseline

## 10) Testing and Acceptance
### Tests
- Unit tests:
  - streak date transitions
  - XP calculation
  - SRS interval updates
- Integration tests:
  - lesson submit updates attempts, progress, activity, streak tables
- E2E tests:
  - signup/login -> complete lesson -> streak increments across days

### Acceptance Criteria
- User can complete daily lessons and maintain streak reliably.
- User can review due words using spaced repetition.
- Dashboard accurately reflects XP and daily goal status.
- App works on mobile and desktop layouts.
- UI matches modern bubbly direction while staying readable and accessible.

## 11) Assumptions and Defaults
- Streak calculations use user timezone, default UTC until profile setting exists.
- Invite-only beta is managed through allowlisted emails.
- AI content is never published without manual QA.
- v1 excludes leagues/leaderboards and streak freeze mechanics.
