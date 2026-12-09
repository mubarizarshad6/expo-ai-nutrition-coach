-- Plateful schema: one person's food log, weigh-ins and AI usage.
-- Every table is private to its owner through Row Level Security. Writes from the app are
-- idempotent upserts; a trigger keeps the newer updated_at so offline replays never go backwards.

-- Profiles ------------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  sex text not null check (sex in ('female', 'male')),
  birth_year int not null check (birth_year between 1900 and 2100),
  height_cm numeric(5, 1) not null check (height_cm between 100 and 250),
  weight_kg numeric(5, 1) not null check (weight_kg between 30 and 300),
  activity text not null check (activity in ('sedentary', 'light', 'moderate', 'active')),
  goal text not null check (goal in ('lose', 'maintain', 'gain')),
  weekly_rate_kg numeric(4, 2) not null default 0 check (weekly_rate_kg between -1 and 0.5),
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  updated_at timestamptz not null default now()
);

-- Meals ---------------------------------------------------------------------------------------
-- Items are a small JSON array ({ name, portion, grams, macros, confidence }) that is always
-- read and written with the meal, so they live on the row instead of a child table.
create table public.meals (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  title text not null check (char_length(title) between 1 and 80),
  logged_at timestamptz not null,
  source text not null check (source in ('photo', 'barcode', 'text', 'plan')),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 20),
  score int check (score between 1 and 10),
  note text check (char_length(note) <= 500),
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index meals_user_day on public.meals (user_id, logged_at desc) where deleted_at is null;

-- Calories for a meal, from its items. Used by the coach context and the weekly view.
create function public.meal_kcal(items jsonb) returns int
language sql immutable
as $$ select coalesce(sum((i -> 'macros' ->> 'kcal')::numeric), 0)::int from jsonb_array_elements(items) i $$;

-- Weigh-ins and water -------------------------------------------------------------------------
create table public.weigh_ins (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kg numeric(5, 1) not null check (kg between 30 and 300),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table public.water_logs (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  glasses int not null check (glasses between 0 and 20),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Last writer wins: an upsert carrying an older updated_at than the stored row is ignored.
create function public.keep_newer() returns trigger
language plpgsql
as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end;
$$;

create trigger profiles_keep_newer before update on public.profiles for each row execute function public.keep_newer();
create trigger meals_keep_newer before update on public.meals for each row execute function public.keep_newer();
create trigger weigh_ins_keep_newer before update on public.weigh_ins for each row execute function public.keep_newer();
create trigger water_logs_keep_newer before update on public.water_logs for each row execute function public.keep_newer();

-- Entitlements and AI usage -------------------------------------------------------------------
-- Written only by the RevenueCat webhook (service role). The app can read its own row.
create table public.entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  expires_at timestamptz,
  event_at timestamptz not null default now()
);

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  feature text not null check (feature in ('scan', 'coach', 'plan')),
  count int not null default 0,
  primary key (user_id, day, feature)
);

create function public.is_pro(p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.entitlements e
    where e.user_id = p_user and e.plan = 'pro' and (e.expires_at is null or e.expires_at > now())
  )
$$;

-- Called by the RevenueCat webhook. Applies an event only if it is newer than the last one stored,
-- because RevenueCat can deliver events late or out of order.
create function public.apply_entitlement_event(p_user uuid, p_plan text, p_expires_at timestamptz, p_event_at timestamptz) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  applied boolean;
begin
  if not exists (select 1 from auth.users where id = p_user) then
    return false;
  end if;
  insert into public.entitlements as e (user_id, plan, expires_at, event_at)
  values (p_user, p_plan, p_expires_at, p_event_at)
  on conflict (user_id) do update set plan = excluded.plan, expires_at = excluded.expires_at, event_at = excluded.event_at
    where e.event_at < excluded.event_at
  returning true into applied;
  return coalesce(applied, false);
end;
$$;

-- Daily limits. Kept in step with src/domain/quota.ts (the app only uses them for messaging).
create function public.ai_limit(p_feature text, p_pro boolean) returns int
language sql immutable
as $$
  select case p_feature
    when 'scan' then case when p_pro then 60 else 3 end
    when 'coach' then case when p_pro then 200 else 10 end
    when 'plan' then case when p_pro then 3 else 0 end
  end
$$;

-- Atomically spend one unit of today's quota. Returns false, and spends nothing, at the limit.
-- `p_day` is the caller's local date so "today" matches what the person sees.
create function public.consume_ai_quota(p_feature text, p_day date default current_date) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  lim int;
  used int;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_day not between current_date - 1 and current_date + 1 then
    raise exception 'day out of range' using errcode = '22023';
  end if;
  lim := public.ai_limit(p_feature, public.is_pro(uid));
  if lim is null then
    raise exception 'unknown feature %', p_feature using errcode = '22023';
  end if;
  if lim = 0 then
    return false;
  end if;
  insert into public.ai_usage as u (user_id, day, feature, count)
  values (uid, p_day, p_feature, 1)
  on conflict (user_id, day, feature) do update set count = u.count + 1
    where u.count < lim
  returning count into used;
  return used is not null and used <= lim;
end;
$$;

-- Give back a unit when the model call fails, so errors never cost the person a scan.
create function public.refund_ai_quota(p_feature text, p_day date default current_date) returns void
language sql security definer set search_path = ''
as $$
  update public.ai_usage set count = greatest(count - 1, 0)
  where user_id = auth.uid() and day = p_day and feature = p_feature
$$;

-- Account deletion (App Store guideline 5.1.1(v)): removes the user and, by cascade, every row.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from storage.objects where bucket_id = 'meal-photos' and (storage.foldername(name))[1] = uid::text;
  delete from auth.users where id = uid;
end;
$$;

-- Row Level Security ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.meals enable row level security;
alter table public.weigh_ins enable row level security;
alter table public.water_logs enable row level security;
alter table public.entitlements enable row level security;
alter table public.ai_usage enable row level security;

create policy "own profile" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "own meals" on public.meals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own weigh-ins" on public.weigh_ins for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own water" on public.water_logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "read own entitlement" on public.entitlements for select to authenticated
  using (user_id = (select auth.uid()));
create policy "read own usage" on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));

-- Entitlements and usage change only through the functions above or the service role.
revoke insert, update, delete on public.entitlements, public.ai_usage from anon, authenticated;
revoke all on all tables in schema public from anon;
revoke execute on function public.delete_my_account(), public.consume_ai_quota(text, date), public.refund_ai_quota(text, date) from anon, public;
revoke execute on function public.apply_entitlement_event(uuid, text, timestamptz, timestamptz) from anon, authenticated, public;
grant execute on function public.apply_entitlement_event(uuid, text, timestamptz, timestamptz) to service_role;
grant execute on function public.delete_my_account(), public.consume_ai_quota(text, date), public.refund_ai_quota(text, date) to authenticated;

-- Meal photos: private bucket, one folder per user ("<user id>/<meal id>.jpg").
insert into storage.buckets (id, name, public) values ('meal-photos', 'meal-photos', false);

create policy "own meal photos" on storage.objects for all to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
