-- Lingora v1 schema foundation
create extension if not exists "uuid-ossp";

create table if not exists languages (
  id uuid primary key default uuid_generate_v4(),
  code text unique not null,
  name text not null
);

create table if not exists language_pairs (
  id uuid primary key default uuid_generate_v4(),
  source_language_id uuid not null references languages(id),
  target_language_id uuid not null references languages(id),
  is_active boolean not null default true,
  unique (source_language_id, target_language_id)
);

create table if not exists vocab_items (
  id uuid primary key default uuid_generate_v4(),
  language_id uuid not null references languages(id),
  lemma text not null,
  pos text,
  frequency_rank int,
  unique (language_id, lemma)
);

create table if not exists translations (
  id uuid primary key default uuid_generate_v4(),
  source_vocab_id uuid not null references vocab_items(id),
  target_vocab_id uuid not null references vocab_items(id),
  pair_id uuid not null references language_pairs(id),
  quality_status text not null default 'reviewed'
);

create table if not exists example_sentences (
  id uuid primary key default uuid_generate_v4(),
  vocab_id uuid not null references vocab_items(id),
  text text not null,
  translation_text text not null
);

create table if not exists lessons (
  id uuid primary key default uuid_generate_v4(),
  pair_id uuid not null references language_pairs(id),
  unit int not null,
  title text not null,
  order_index int not null
);

create table if not exists lesson_words (
  lesson_id uuid not null references lessons(id),
  vocab_id uuid not null references vocab_items(id),
  weight int not null default 1,
  primary key (lesson_id, vocab_id)
);

create table if not exists user_word_progress (
  user_id uuid not null,
  vocab_id uuid not null references vocab_items(id),
  pair_id uuid not null references language_pairs(id),
  ease int not null default 250,
  interval_days int not null default 1,
  next_review_at timestamptz not null default now(),
  last_result text,
  primary key (user_id, vocab_id, pair_id)
);

create table if not exists lesson_attempts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null,
  lesson_id uuid not null references lessons(id),
  score int not null,
  xp_earned int not null,
  completed_at timestamptz not null default now()
);

create table if not exists daily_activity (
  user_id uuid not null,
  activity_date date not null,
  lessons_completed int not null default 0,
  xp_earned int not null default 0,
  primary key (user_id, activity_date)
);

create table if not exists streak_state (
  user_id uuid primary key,
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_active_date date
);

create table if not exists daily_goals (
  user_id uuid primary key,
  xp_goal int not null default 50
);

create table if not exists lesson_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references lessons(id) on delete cascade,
  pair_id uuid not null references language_pairs(id),
  questions jsonb not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  canceled_at timestamptz
);

alter table lesson_sessions
  add column if not exists canceled_at timestamptz;

create unique index if not exists lesson_sessions_one_active_per_user_idx
  on lesson_sessions (user_id)
  where consumed_at is null and canceled_at is null;

create table if not exists user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

alter table user_word_progress enable row level security;
alter table lesson_attempts enable row level security;
alter table daily_activity enable row level security;
alter table streak_state enable row level security;
alter table daily_goals enable row level security;
alter table lesson_sessions enable row level security;
alter table user_roles enable row level security;

drop policy if exists "user_word_progress_owner_select" on user_word_progress;
create policy "user_word_progress_owner_select"
  on user_word_progress
  for select
  using (auth.uid() = user_id);

drop policy if exists "user_word_progress_owner_modify" on user_word_progress;
create policy "user_word_progress_owner_modify"
  on user_word_progress
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "lesson_attempts_owner_select" on lesson_attempts;
create policy "lesson_attempts_owner_select"
  on lesson_attempts
  for select
  using (auth.uid() = user_id);

drop policy if exists "lesson_attempts_owner_insert" on lesson_attempts;
create policy "lesson_attempts_owner_insert"
  on lesson_attempts
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "daily_activity_owner_select" on daily_activity;
create policy "daily_activity_owner_select"
  on daily_activity
  for select
  using (auth.uid() = user_id);

drop policy if exists "daily_activity_owner_modify" on daily_activity;
create policy "daily_activity_owner_modify"
  on daily_activity
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "streak_state_owner_select" on streak_state;
create policy "streak_state_owner_select"
  on streak_state
  for select
  using (auth.uid() = user_id);

drop policy if exists "streak_state_owner_modify" on streak_state;
create policy "streak_state_owner_modify"
  on streak_state
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "daily_goals_owner_select" on daily_goals;
create policy "daily_goals_owner_select"
  on daily_goals
  for select
  using (auth.uid() = user_id);

drop policy if exists "daily_goals_owner_modify" on daily_goals;
create policy "daily_goals_owner_modify"
  on daily_goals
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "lesson_sessions_owner_select" on lesson_sessions;
create policy "lesson_sessions_owner_select"
  on lesson_sessions
  for select
  using (auth.uid() = user_id);

drop policy if exists "lesson_sessions_owner_modify" on lesson_sessions;
create policy "lesson_sessions_owner_modify"
  on lesson_sessions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_roles_owner_read" on user_roles;
create policy "user_roles_owner_read"
  on user_roles
  for select
  using (auth.uid() = user_id);

drop function if exists public.submit_lesson_session(uuid, uuid, integer, integer, date, integer, integer, jsonb);
create or replace function public.submit_lesson_session(
  p_session_id uuid,
  p_lesson_id uuid,
  p_score int,
  p_xp_earned int,
  p_today date,
  p_current_streak int,
  p_longest_streak int,
  p_progress jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_pair_id uuid;
  v_xp_today int;
  v_lessons_today int;
begin
  select pair_id
    into v_pair_id
  from lesson_sessions
  where id = p_session_id
    and lesson_id = p_lesson_id
    and user_id = auth.uid()
    and consumed_at is null
    and canceled_at is null
    and expires_at > v_now
  for update;

  if not found then
    raise exception 'Session is missing, consumed, expired, or unauthorized.';
  end if;

  insert into lesson_attempts (user_id, lesson_id, score, xp_earned)
  values (auth.uid(), p_lesson_id, p_score, p_xp_earned);

  insert into daily_activity (user_id, activity_date, lessons_completed, xp_earned)
  values (auth.uid(), p_today, 1, p_xp_earned)
  on conflict (user_id, activity_date)
  do update
    set lessons_completed = daily_activity.lessons_completed + 1,
        xp_earned = daily_activity.xp_earned + excluded.xp_earned
  returning xp_earned, lessons_completed into v_xp_today, v_lessons_today;

  insert into streak_state (user_id, current_streak, longest_streak, last_active_date)
  values (auth.uid(), p_current_streak, p_longest_streak, p_today)
  on conflict (user_id)
  do update
    set current_streak = excluded.current_streak,
        longest_streak = excluded.longest_streak,
        last_active_date = excluded.last_active_date;

  insert into user_word_progress (user_id, vocab_id, pair_id, interval_days, next_review_at, last_result)
  select
    auth.uid(),
    (row_item->>'vocab_id')::uuid,
    v_pair_id,
    (row_item->>'interval_days')::int,
    (row_item->>'next_review_at')::timestamptz,
    row_item->>'last_result'
  from jsonb_array_elements(p_progress) as row_item
  on conflict (user_id, vocab_id, pair_id)
  do update
    set interval_days = excluded.interval_days,
        next_review_at = excluded.next_review_at,
        last_result = excluded.last_result;

  update lesson_sessions
  set consumed_at = v_now
  where id = p_session_id
    and user_id = auth.uid()
    and consumed_at is null
    and canceled_at is null;

  return jsonb_build_object(
    'xp_today', v_xp_today,
    'lessons_today', v_lessons_today
  );
end;
$$;

revoke all on function public.submit_lesson_session(uuid, uuid, integer, integer, date, integer, integer, jsonb) from public;
grant execute on function public.submit_lesson_session(uuid, uuid, integer, integer, date, integer, integer, jsonb) to authenticated;

drop function if exists public.submit_review_results(date, integer, jsonb);
create or replace function public.submit_review_results(
  p_today date,
  p_xp_earned int,
  p_progress jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_xp_today int;
begin
  insert into user_word_progress (user_id, vocab_id, pair_id, interval_days, next_review_at, last_result)
  select
    auth.uid(),
    (row_item->>'vocab_id')::uuid,
    (row_item->>'pair_id')::uuid,
    (row_item->>'interval_days')::int,
    (row_item->>'next_review_at')::timestamptz,
    row_item->>'last_result'
  from jsonb_array_elements(p_progress) as row_item
  on conflict (user_id, vocab_id, pair_id)
  do update
    set interval_days = excluded.interval_days,
        next_review_at = excluded.next_review_at,
        last_result = excluded.last_result;

  insert into daily_activity (user_id, activity_date, lessons_completed, xp_earned)
  values (auth.uid(), p_today, 0, p_xp_earned)
  on conflict (user_id, activity_date)
  do update
    set xp_earned = daily_activity.xp_earned + excluded.xp_earned
  returning xp_earned into v_xp_today;

  return jsonb_build_object('xp_today', v_xp_today);
end;
$$;

revoke all on function public.submit_review_results(date, integer, jsonb) from public;
grant execute on function public.submit_review_results(date, integer, jsonb) to authenticated;
