-- 0033_security_hardening.sql
-- Closes privilege-escalation gaps in the wellness (wl_) schema:
--   * wl_members:  no direct client INSERT; UPDATE can't touch is_admin/program_id.
--   * Creating and joining a program go through two SECURITY DEFINER RPCs.
--   * wl_checkins: UPDATE can't move a row to another program; duration is bounded.
--   * storage:     writes to the `wellness` bucket are limited to <auth.uid()>/...
--
-- Deploy together with the app version that calls these RPCs: older clients
-- insert into wl_members directly, which this migration blocks.
--
-- Idempotent: safe to re-run.

-- ---------------------------------------------------------------------------
-- wl_members RLS
-- ---------------------------------------------------------------------------
-- No INSERT policy at all: with RLS enabled that denies every direct insert.
-- Membership is only created by the RPCs below.
drop policy if exists "wl_members_insert" on public.wl_members;

-- wl_my_program() / wl_is_admin() (0029) are SECURITY DEFINER, so they don't
-- recurse through RLS, and STABLE, so they read the row as it was before this
-- UPDATE. The new row therefore has to keep the caller's current values.
drop policy if exists "wl_members_update" on public.wl_members;
create policy "wl_members_update" on public.wl_members
  for update to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and program_id = public.wl_my_program()
    and is_admin = public.wl_is_admin()
  );

-- ---------------------------------------------------------------------------
-- Invite codes: matched case-insensitively, so they must be unique that way too
-- (otherwise "ACME-x" could shadow "acme-x").
-- ---------------------------------------------------------------------------
create unique index if not exists wl_programs_invite_code_lower_idx
  on public.wl_programs (lower(invite_code));

create or replace function public.wl_program_by_code(p_code text)
returns table (
  id uuid,
  name text,
  days_goal int,
  mins_per_day int,
  bank_hours_per_month numeric,
  monthly_bonus_cents int
)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.days_goal, p.mins_per_day, p.bank_hours_per_month, p.monthly_bonus_cents
  from public.wl_programs p
  where lower(p.invite_code) = lower(trim(p_code));
$$;
grant execute on function public.wl_program_by_code(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: create a program and make the caller its admin (one transaction)
-- ---------------------------------------------------------------------------
create or replace function public.wl_create_program_and_admin(
  p_name text,
  p_days_goal int,
  p_mins_per_day int,
  p_bank_hours_per_month numeric,
  p_monthly_bonus_cents int,
  p_invite_code text,
  p_member_name text,
  p_avatar_url text default null
)
returns public.wl_programs
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_program public.wl_programs;
begin
  if v_uid is null then
    raise exception 'You need to be signed in to create a group.' using errcode = '42501';
  end if;
  if exists (select 1 from public.wl_members m where m.id = v_uid) then
    raise exception 'You already belong to a group.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Group name is required.' using errcode = '22023';
  end if;
  if coalesce(trim(p_member_name), '') = '' then
    raise exception 'Your name is required.' using errcode = '22023';
  end if;
  if coalesce(trim(p_invite_code), '') = '' then
    raise exception 'Invite code is required.' using errcode = '22023';
  end if;
  if p_days_goal is null or p_days_goal not between 1 and 31
    or p_mins_per_day is null or p_mins_per_day not between 1 and 1440
    or p_bank_hours_per_month is null or p_bank_hours_per_month not between 0 and 744
    or p_monthly_bonus_cents is null or p_monthly_bonus_cents < 0
  then
    raise exception 'Program settings are out of range.' using errcode = '22023';
  end if;

  insert into public.wl_programs (
    name, days_goal, mins_per_day, bank_hours_per_month,
    monthly_bonus_cents, invite_code, created_by
  ) values (
    trim(p_name), p_days_goal, p_mins_per_day, p_bank_hours_per_month,
    p_monthly_bonus_cents, lower(trim(p_invite_code)), v_uid
  )
  returning * into v_program;

  insert into public.wl_members (id, program_id, name, avatar_url, is_admin)
  values (v_uid, v_program.id, trim(p_member_name), nullif(trim(p_avatar_url), ''), true);

  return v_program;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: join a program with a valid invite code (never as admin)
-- ---------------------------------------------------------------------------
create or replace function public.wl_join_program_by_code(
  p_code text,
  p_display_name text,
  p_avatar_url text default null
)
returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid        uuid := auth.uid();
  v_program_id uuid;
begin
  if v_uid is null then
    raise exception 'You need to be signed in to join a group.' using errcode = '42501';
  end if;
  if coalesce(trim(p_display_name), '') = '' then
    raise exception 'Your name is required.' using errcode = '22023';
  end if;

  select p.id into v_program_id
  from public.wl_programs p
  where lower(p.invite_code) = lower(trim(p_code));
  if v_program_id is null then
    raise exception 'That invite code isn''t valid. Ask your admin for a fresh one.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.wl_members m where m.id = v_uid) then
    raise exception 'You already belong to a group.' using errcode = 'P0001';
  end if;

  insert into public.wl_members (id, program_id, name, avatar_url, is_admin)
  values (v_uid, v_program_id, trim(p_display_name), nullif(trim(p_avatar_url), ''), false);

  return v_program_id;
end;
$$;

-- Functions are executable by PUBLIC by default; narrow these to signed-in users.
revoke all on function public.wl_create_program_and_admin(text, int, int, numeric, int, text, text, text) from public, anon;
revoke all on function public.wl_join_program_by_code(text, text, text) from public, anon;
grant execute on function public.wl_create_program_and_admin(text, int, int, numeric, int, text, text, text) to authenticated;
grant execute on function public.wl_join_program_by_code(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- wl_checkins: RLS + duration bounds
-- ---------------------------------------------------------------------------
drop policy if exists "wl_checkins_modify" on public.wl_checkins;
create policy "wl_checkins_modify" on public.wl_checkins
  for update to authenticated
  using (member_id = auth.uid())
  with check (member_id = auth.uid() and program_id = public.wl_my_program());

-- The old default (0) would always violate the constraint below.
alter table public.wl_checkins alter column duration_minutes drop default;

-- Added NOT VALID so an out-of-range historical row can't block the migration;
-- new and updated rows are always checked. Validation is then attempted.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'wl_checkins_duration_minutes_check'
      and conrelid = 'public.wl_checkins'::regclass
  ) then
    alter table public.wl_checkins
      add constraint wl_checkins_duration_minutes_check
      check (duration_minutes > 0 and duration_minutes <= 1440) not valid;
  end if;

  begin
    alter table public.wl_checkins validate constraint wl_checkins_duration_minutes_check;
  exception when check_violation then
    raise warning 'wl_checkins has existing rows with duration_minutes outside 1-1440; fix them and re-run this migration to validate the constraint.';
  end;
end$$;

-- ---------------------------------------------------------------------------
-- Storage: only write inside your own <auth.uid()>/ folder. Public read
-- (wl_storage_read, 0029) is unchanged so avatars and photos keep rendering.
-- ---------------------------------------------------------------------------
drop policy if exists "wl_storage_write" on storage.objects;
create policy "wl_storage_write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'wellness' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "wl_storage_update" on storage.objects;
create policy "wl_storage_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'wellness' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'wellness' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "wl_storage_delete" on storage.objects;
create policy "wl_storage_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'wellness' and (storage.foldername(name))[1] = auth.uid()::text);
