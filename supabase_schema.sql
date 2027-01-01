-- =============================================================================
-- MARATHON TIMING, LIVE LEADERBOARD & E-CERTIFICATE SYSTEM
-- Complete Supabase Schema (100% Free Tier Compatible)
--
-- HOW TO USE:
-- 1. Open your Supabase project -> SQL Editor -> New Query
-- 2. Paste this entire file and click "Run"
-- 3. Safe to re-run without duplicating default rows or breaking policies.
-- =============================================================================

-- Enable UUID helper
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

-- 1a. Race categories (3K and 6K with independent editable start & end times)
create table if not exists public.races (
  id text primary key check (id in ('3k', '6k')),
  name text not null,
  distance_km numeric not null check (distance_km > 0),
  start_time timestamptz null,
  end_time timestamptz null,
  updated_at timestamptz not null default now()
);

-- Seed default 3K and 6K races
insert into public.races (id, name, distance_km, start_time)
values
  ('3k', '3 KM Run', 3, null),
  ('6k', '6 KM Run', 6, null)
on conflict (id) do nothing;

-- 1b. Runners (supports 3-digit, 4-digit, or 5-digit+ bib numbers as text)
-- cert_code is a permanent unique 6-digit code auto-generated for each runner.
-- msg_status tracks whether the WhatsApp announcement/code was sent ('not_sent', 'sent', 'failed').
create table if not exists public.runners (
  id uuid primary key default gen_random_uuid(),
  bib_number text not null unique,
  full_name text not null,
  category text not null check (category in ('3k', '6k')),
  whatsapp_number text not null,
  whatsapp_last4 text generated always as (
    right(regexp_replace(whatsapp_number, '\D', '', 'g'), 4)
  ) stored,
  cert_code text unique,
  msg_status text not null default 'not_sent' check (msg_status in ('not_sent', 'sent', 'failed')),
  msg_sent_at timestamptz null,
  msg_error text null,
  created_at timestamptz not null default now()
);

create index if not exists idx_runners_category on public.runners(category);
create index if not exists idx_runners_bib on public.runners(bib_number);

-- Helper: generate a unique 6-digit numeric certificate code
create or replace function public.generate_unique_cert_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  loop
    v_code := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    exit when not exists (select 1 from public.runners where cert_code = v_code);
  end loop;
  return v_code;
end;
$$;

create or replace function public.assign_runner_cert_code()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.cert_code is null or trim(new.cert_code) = '' then
    new.cert_code := public.generate_unique_cert_code();
  else
    new.cert_code := regexp_replace(trim(new.cert_code), '\D', '', 'g');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_runners_cert_code on public.runners;
create trigger trg_runners_cert_code
  before insert on public.runners
  for each row execute function public.assign_runner_cert_code();

-- 1b2. WhatsApp Message Template, Schedule & Live Sender State (single row id = 1, admin-only)
create table if not exists public.message_settings (
  id int primary key check (id = 1),
  template_text text not null default '',
  scheduled_at timestamptz null,
  target_category text not null default 'all' check (target_category in ('all', '3k', '6k')),
  send_requested boolean not null default false,
  stop_requested boolean not null default false,
  test_phone text null,
  sender_status text not null default 'offline' check (sender_status in ('offline', 'starting', 'qr_ready', 'connected', 'sending', 'error')),
  sender_qr text null,
  sender_phone text null,
  sender_name text null,
  sender_log text null,
  sender_heartbeat_at timestamptz null,
  updated_at timestamptz not null default now()
);

insert into public.message_settings (id, template_text)
values (1, '')
on conflict (id) do nothing;

-- 1c. Volunteer Checkers (unlimited, universal links — category auto-matched by runner BIB)
create table if not exists public.checkers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'all' check (category in ('all', '3k', '6k')),
  token text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 1d. Finish Logs
-- NOTE: No duplicate guard on bib_number (volunteers & admin manage duplicates freely).
-- client_event_id only prevents the exact same offline tap from uploading twice on retry.
create table if not exists public.finish_logs (
  id uuid primary key default gen_random_uuid(),
  bib_number text not null,
  category text not null check (category in ('3k', '6k')),
  checker_id uuid null references public.checkers(id) on delete set null,
  client_event_id text null unique,
  finish_timestamp timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_finish_logs_category on public.finish_logs(category);
create index if not exists idx_finish_logs_bib on public.finish_logs(bib_number);
create index if not exists idx_finish_logs_ts on public.finish_logs(finish_timestamp desc);

-- 1e. Certificate Settings (single row id = 1)
create table if not exists public.certificate_settings (
  id int primary key check (id = 1),
  background_url text null,
  time_format text not null default 'mm:ss_min' check (time_format in ('mm:ss_min', 'mm:ss', 'words')),
  allow_name_save boolean not null default false,
  fields_config jsonb not null default '{
    "full_name": {
      "xPct": 50,
      "yPct": 44,
      "fontSize": 56,
      "fontFamily": "Montserrat",
      "fontWeight": "700",
      "color": "#111827",
      "align": "center",
      "prefix": ""
    },
    "bib_number": {
      "xPct": 32,
      "yPct": 63,
      "fontSize": 32,
      "fontFamily": "Montserrat",
      "fontWeight": "600",
      "color": "#374151",
      "align": "center",
      "prefix": "BIB #"
    },
    "finish_time": {
      "xPct": 68,
      "yPct": 63,
      "fontSize": 32,
      "fontFamily": "Montserrat",
      "fontWeight": "700",
      "color": "#2563EB",
      "align": "center",
      "prefix": ""
    }
  }'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.certificate_settings (id) values (1)
on conflict (id) do nothing;

-- 1f. Site Branding & Theme Settings (single row id = 1)
create table if not exists public.site_settings (
  id int primary key check (id = 1),
  header_text text not null default 'Duronto Pothchola 2027',
  logo_url text null,
  logo_height_px int not null default 52 check (logo_height_px between 28 and 160),
  poster_url text null,
  about_text text null,
  main_color_hex text not null default '#0E473A',
  brand_color_hex text not null default '#0E473A',
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values (1)
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- 2. UPDATED_AT TRIGGER
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_races_updated_at on public.races;
create trigger trg_races_updated_at
  before update on public.races
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_cert_settings_updated_at on public.certificate_settings;
create trigger trg_cert_settings_updated_at
  before update on public.certificate_settings
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_site_settings_updated_at on public.site_settings;
create trigger trg_site_settings_updated_at
  before update on public.site_settings
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_message_settings_updated_at on public.message_settings;
create trigger trg_message_settings_updated_at
  before update on public.message_settings
  for each row execute function public.handle_updated_at();

-- -----------------------------------------------------------------------------
-- 3. PUBLIC LEADERBOARD VIEW (NO WHATSAPP NUMBERS EXPOSED!)
-- Calculates elapsed_seconds (in seconds -> displayed in minutes on frontend),
-- pace_sec_per_km, and rank separately for 3K and 6K.
-- When duplicate logs exist for a bib in finish_logs, leaderboard picks the
-- earliest finish time per (category, bib_number). Admin sees ALL raw logs.
-- -----------------------------------------------------------------------------
drop view if exists public.public_results;

create view public.public_results
with (security_invoker = false)
as
with best_logs as (
  select distinct on (fl.category, fl.bib_number)
    fl.id as log_id,
    fl.bib_number,
    fl.category,
    fl.finish_timestamp,
    r.distance_km,
    r.start_time,
    case
      when r.start_time is not null then
        greatest(0, extract(epoch from (fl.finish_timestamp - r.start_time))::numeric)
      else null
    end as elapsed_seconds
  from public.finish_logs fl
  join public.races r on r.id = fl.category
  order by fl.category, fl.bib_number, fl.finish_timestamp asc
),
enriched as (
  select
    bl.log_id,
    bl.bib_number,
    coalesce(rn.full_name, 'Bib #' || bl.bib_number) as full_name,
    (rn.id is not null) as is_registered,
    bl.category,
    bl.distance_km,
    bl.elapsed_seconds,
    case
      when bl.elapsed_seconds is not null and bl.distance_km > 0
        then (bl.elapsed_seconds / bl.distance_km)
      else null
    end as pace_sec_per_km,
    bl.finish_timestamp
  from best_logs bl
  left join public.runners rn on rn.bib_number = bl.bib_number
)
select
  case
    when elapsed_seconds is not null then
      row_number() over (partition by category order by elapsed_seconds asc, finish_timestamp asc)
    else null
  end as rank,
  log_id,
  bib_number,
  full_name,
  is_registered,
  category,
  distance_km,
  elapsed_seconds,
  pace_sec_per_km,
  finish_timestamp
from enriched
order by category asc, elapsed_seconds asc nulls last, finish_timestamp asc;

-- -----------------------------------------------------------------------------
-- 4. SECURE RPC FUNCTIONS
-- -----------------------------------------------------------------------------

-- 4a. Get server time for phone clock-drift compensation
create or replace function public.get_server_time()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select now();
$$;

-- 4b. Validate a volunteer checker token (returns checker + ALL races metadata)
create or replace function public.validate_checker(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_checker public.checkers%rowtype;
  v_races jsonb;
begin
  select * into v_checker
  from public.checkers
  where token = trim(p_token)
  limit 1;

  if not found then
    return jsonb_build_object('valid', false, 'reason', 'invalid_token');
  end if;

  if not v_checker.is_active then
    return jsonb_build_object('valid', false, 'reason', 'inactive', 'name', v_checker.name);
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'name', r.name,
        'distance_km', r.distance_km,
        'start_time', r.start_time,
        'end_time', r.end_time
      )
      order by r.id
    ),
    '[]'::jsonb
  )
  into v_races
  from public.races r;

  return jsonb_build_object(
    'valid', true,
    'id', v_checker.id,
    'name', v_checker.name,
    'category', v_checker.category,
    'races', v_races,
    'server_time', now()
  );
end;
$$;

-- 4b2. Get minimal runner roster for active checker phone (NO WhatsApp numbers exposed!)
-- Enables instant online & offline BIB validation before activating Save button.
create or replace function public.get_checker_roster(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_checker public.checkers%rowtype;
  v_roster jsonb;
begin
  select * into v_checker
  from public.checkers
  where token = trim(coalesce(p_token, ''))
    and is_active = true
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_or_inactive_checker', 'runners', '[]'::jsonb);
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'bib_number', rn.bib_number,
        'full_name', rn.full_name,
        'category', rn.category
      )
      order by rn.bib_number
    ),
    '[]'::jsonb
  )
  into v_roster
  from public.runners rn;

  return jsonb_build_object('ok', true, 'runners', v_roster);
end;
$$;

-- 4c. Log a finish from a volunteer phone (NO duplicate bib blocking)
-- ALWAYS resolves category from public.runners by bib_number (never from checker).
-- Rejects unknown bibs ('invalid_bib') and taps recorded AFTER that runner's race end_time.
create or replace function public.log_finish(
  p_token text,
  p_bib text,
  p_timestamp timestamptz,
  p_event_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_checker public.checkers%rowtype;
  v_race public.races%rowtype;
  v_runner public.runners%rowtype;
  v_log public.finish_logs%rowtype;
  v_clean_bib text;
  v_tap_ts timestamptz;
  v_elapsed numeric;
begin
  v_clean_bib := trim(coalesce(p_bib, ''));
  if v_clean_bib = '' then
    return jsonb_build_object('ok', false, 'error', 'empty_bib');
  end if;

  select * into v_checker
  from public.checkers
  where token = trim(coalesce(p_token, ''))
  limit 1;

  if not found or not v_checker.is_active then
    return jsonb_build_object('ok', false, 'error', 'invalid_or_inactive_checker');
  end if;

  -- Strictly validate BIB against registered runners & use the RUNNER's real category
  select * into v_runner from public.runners where bib_number = v_clean_bib limit 1;
  if not found then
    return jsonb_build_object(
      'ok', false,
      'error', 'invalid_bib',
      'bib_number', v_clean_bib
    );
  end if;

  select * into v_race from public.races where id = v_runner.category;
  v_tap_ts := coalesce(p_timestamp, now());

  -- Idempotent insert ONLY on client_event_id (for safe offline retry)
  if p_event_id is not null and trim(p_event_id) <> '' then
    select * into v_log from public.finish_logs where client_event_id = trim(p_event_id) limit 1;
  end if;

  if v_log.id is null and v_race.end_time is not null and v_tap_ts > v_race.end_time then
    return jsonb_build_object(
      'ok', false,
      'error', 'race_ended',
      'category', v_runner.category,
      'end_time', v_race.end_time
    );
  end if;

  if v_log.id is null then
    insert into public.finish_logs (bib_number, category, checker_id, client_event_id, finish_timestamp)
    values (
      v_runner.bib_number,
      v_runner.category,
      v_checker.id,
      nullif(trim(coalesce(p_event_id, '')), ''),
      v_tap_ts
    )
    returning * into v_log;
  end if;

  if v_race.start_time is not null then
    v_elapsed := greatest(0, extract(epoch from (v_log.finish_timestamp - v_race.start_time))::numeric);
  else
    v_elapsed := null;
  end if;

  return jsonb_build_object(
    'ok', true,
    'log_id', v_log.id,
    'bib_number', v_log.bib_number,
    'category', v_log.category,
    'finish_timestamp', v_log.finish_timestamp,
    'elapsed_seconds', v_elapsed,
    'runner_found', true,
    'runner_name', v_runner.full_name
  );
end;
$$;

-- 4d. Verify runner identity for Certificate Portal (Bib + permanent unique 6-digit code)
drop function if exists public.verify_certificate(text, text);
create or replace function public.verify_certificate(
  p_bib text,
  p_code text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_runner public.runners%rowtype;
  v_log public.finish_logs%rowtype;
  v_race public.races%rowtype;
  v_clean_bib text;
  v_clean_code text;
  v_elapsed numeric;
  v_pace numeric;
begin
  v_clean_bib := trim(coalesce(p_bib, ''));
  v_clean_code := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');

  if v_clean_bib = '' or length(v_clean_code) <> 6 then
    return jsonb_build_object('found', false, 'error', 'invalid_input');
  end if;

  select * into v_runner
  from public.runners
  where bib_number = v_clean_bib
    and cert_code = v_clean_code
  limit 1;

  if not found then
    return jsonb_build_object('found', false, 'error', 'not_matched');
  end if;

  select * into v_race from public.races where id = v_runner.category;

  select * into v_log
  from public.finish_logs
  where bib_number = v_runner.bib_number
    and category = v_runner.category
  order by finish_timestamp asc
  limit 1;

  -- Fallback if volunteer logged bib under the other category by mistake
  if v_log.id is null then
    select * into v_log
    from public.finish_logs
    where bib_number = v_runner.bib_number
    order by finish_timestamp asc
    limit 1;
    if v_log.id is not null then
      select * into v_race from public.races where id = v_log.category;
    end if;
  end if;

  if v_log.id is null then
    return jsonb_build_object(
      'found', true,
      'finished', false,
      'error', 'no_finish_time',
      'bib_number', v_runner.bib_number,
      'full_name', v_runner.full_name,
      'category', v_runner.category
    );
  end if;

  if v_race.start_time is null then
    return jsonb_build_object(
      'found', true,
      'finished', false,
      'error', 'race_not_started',
      'bib_number', v_runner.bib_number,
      'full_name', v_runner.full_name,
      'category', v_runner.category
    );
  end if;

  v_elapsed := greatest(0, extract(epoch from (v_log.finish_timestamp - v_race.start_time))::numeric);
  v_pace := v_elapsed / nullif(v_race.distance_km, 0);

  return jsonb_build_object(
    'found', true,
    'finished', true,
    'bib_number', v_runner.bib_number,
    'full_name', v_runner.full_name,
    'category', v_race.id,
    'race_name', v_race.name,
    'distance_km', v_race.distance_km,
    'elapsed_seconds', v_elapsed,
    'pace_sec_per_km', v_pace
  );
end;
$$;

-- 4e. Optional: Allow runner to save corrected name ONLY if admin enabled allow_name_save
drop function if exists public.update_runner_name_by_cert(text, text, text);
create or replace function public.update_runner_name_by_cert(
  p_bib text,
  p_code text,
  p_new_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_allow boolean;
  v_clean_bib text;
  v_clean_code text;
  v_clean_name text;
begin
  select allow_name_save into v_allow from public.certificate_settings where id = 1;
  if not coalesce(v_allow, false) then
    return jsonb_build_object('ok', false, 'error', 'disabled');
  end if;

  v_clean_bib := trim(coalesce(p_bib, ''));
  v_clean_code := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  v_clean_name := trim(coalesce(p_new_name, ''));

  if v_clean_bib = '' or length(v_clean_code) <> 6 or v_clean_name = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid_input');
  end if;

  update public.runners
  set full_name = v_clean_name
  where bib_number = v_clean_bib
    and cert_code = v_clean_code;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_matched');
  end if;

  return jsonb_build_object('ok', true, 'full_name', v_clean_name);
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) & GRANTS
-- -----------------------------------------------------------------------------
alter table public.races enable row level security;
alter table public.runners enable row level security;
alter table public.checkers enable row level security;
alter table public.finish_logs enable row level security;
alter table public.certificate_settings enable row level security;
alter table public.site_settings enable row level security;
alter table public.message_settings enable row level security;

-- Drop old policies so re-running is safe
drop policy if exists "Public read races" on public.races;
drop policy if exists "Admin all races" on public.races;
drop policy if exists "Admin all runners" on public.runners;
drop policy if exists "Admin all checkers" on public.checkers;
drop policy if exists "Admin all finish_logs" on public.finish_logs;
drop policy if exists "Public read certificate_settings" on public.certificate_settings;
drop policy if exists "Admin all certificate_settings" on public.certificate_settings;
drop policy if exists "Public read site_settings" on public.site_settings;
drop policy if exists "Admin all site_settings" on public.site_settings;
drop policy if exists "Admin all message_settings" on public.message_settings;

-- Races: public can read start times/names; only authenticated admin can modify
create policy "Public read races" on public.races
  for select to anon, authenticated using (true);
create policy "Admin all races" on public.races
  for all to authenticated using (true) with check (true);

-- Runners: ONLY authenticated admin can read/write directly (protects WhatsApp numbers!)
create policy "Admin all runners" on public.runners
  for all to authenticated using (true) with check (true);

-- Checkers: ONLY authenticated admin can read/write directly
create policy "Admin all checkers" on public.checkers
  for all to authenticated using (true) with check (true);

-- Finish logs: ONLY authenticated admin can read/write directly
-- (volunteers write via secure log_finish RPC; leaderboard reads public_results view)
create policy "Admin all finish_logs" on public.finish_logs
  for all to authenticated using (true) with check (true);

-- Certificate settings: public can read layout/background; admin can edit
create policy "Public read certificate_settings" on public.certificate_settings
  for select to anon, authenticated using (true);
create policy "Admin all certificate_settings" on public.certificate_settings
  for all to authenticated using (true) with check (true);

-- Site branding settings: public can read logo/colors/header; admin can edit
create policy "Public read site_settings" on public.site_settings
  for select to anon, authenticated using (true);
create policy "Admin all site_settings" on public.site_settings
  for all to authenticated using (true) with check (true);

-- Message template & schedule settings: ONLY authenticated admin
create policy "Admin all message_settings" on public.message_settings
  for all to authenticated using (true) with check (true);

-- Grants for Data API tables, view & RPCs
grant usage on schema public to anon, authenticated;

grant select on table public.races, public.certificate_settings, public.site_settings to anon, authenticated;
grant insert, update, delete on table public.races, public.certificate_settings, public.site_settings to authenticated;

revoke all on table public.runners, public.checkers, public.finish_logs, public.message_settings from anon;
grant select, insert, update, delete on table public.runners, public.checkers, public.finish_logs, public.message_settings to authenticated;

grant select on public.public_results to anon, authenticated;
grant execute on function public.get_server_time() to anon, authenticated;
grant execute on function public.validate_checker(text) to anon, authenticated;
grant execute on function public.get_checker_roster(text) to anon, authenticated;
grant execute on function public.log_finish(text, text, timestamptz, text) to anon, authenticated;
grant execute on function public.verify_certificate(text, text) to anon, authenticated;
grant execute on function public.update_runner_name_by_cert(text, text, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6. STORAGE BUCKET (for blank Canva certificate PNG/JPG & Logo)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('marathon-assets', 'marathon-assets', true)
on conflict (id) do update set public = true;

drop policy if exists "Public read marathon-assets" on storage.objects;
drop policy if exists "Admin upload marathon-assets" on storage.objects;
drop policy if exists "Admin update marathon-assets" on storage.objects;
drop policy if exists "Admin delete marathon-assets" on storage.objects;

create policy "Public read marathon-assets" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'marathon-assets');

create policy "Admin upload marathon-assets" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'marathon-assets');

create policy "Admin update marathon-assets" on storage.objects
  for update to authenticated
  using (bucket_id = 'marathon-assets');

create policy "Admin delete marathon-assets" on storage.objects
  for delete to authenticated
  using (bucket_id = 'marathon-assets');

-- -----------------------------------------------------------------------------
-- 7. REALTIME PUBLICATION (for instant Live Leaderboard & Admin updates)
-- -----------------------------------------------------------------------------
do $$
declare
  v_table text;
begin
  foreach v_table in array array['finish_logs', 'races', 'site_settings', 'certificate_settings', 'message_settings', 'runners']
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end $$;
