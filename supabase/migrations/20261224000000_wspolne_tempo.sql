begin;

create schema tempo_private;
revoke all on schema tempo_private from public, anon, authenticated;

create function tempo_private.valid_choices(items text[], allowed text[], min_count int, max_count int)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cardinality(items) between min_count and max_count
    and pg_catalog.array_ndims(items) = 1
    and items <@ allowed
    and cardinality(items) = (select count(distinct value) from unnest(items) as words(value)), false);
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  birth_date date not null check (birth_date >= date '1900-01-01'
    and birth_date <= (current_date - interval '18 years')::date),
  city text not null check (char_length(btrim(city)) between 1 and 80),
  gender text not null check (gender in ('woman', 'man', 'nonbinary')),
  preferences text[] not null check (tempo_private.valid_choices(preferences,
    array['woman','man','nonbinary'], 1, 3)),
  goals text[] not null check (tempo_private.valid_choices(goals,
    array['dating','gym_buddy','sport_buddy','friends'], 1, 4)),
  bio text not null check (char_length(btrim(bio)) between 1 and 300),
  sports text[] not null check (tempo_private.valid_choices(sports,
    array['bieganie','siłownia','rower','pływanie','tenis','padel','piłka nożna','siatkówka',
          'koszykówka','joga','wspinaczka','trekking','sporty walki','taniec','inne'], 1, 5)),
  height_cm smallint not null check (height_cm between 1 and 999),
  weight_kg smallint not null check (weight_kg between 1 and 999),
  hide_weight boolean not null default true,
  avatar_path text not null check (avatar_path ~
    ('^' || id::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](jpg|png|webp)$'))
);

create table public.swipes (
  actor_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  decision text not null check (decision in ('like','skip')),
  primary key (actor_id, target_id),
  check (actor_id <> target_id)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_low uuid not null references public.profiles(id) on delete cascade,
  user_high uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  unique (user_low, user_high),
  check (user_low < user_high)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body, E' \t\n\r\f\013')) between 1 and 1000),
  created_at timestamptz not null default clock_timestamp()
);

create table public.blocks (
  actor_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (actor_id, target_id),
  check (actor_id <> target_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  check (author_id <> target_id)
);

create index profiles_city_idx on public.profiles (lower(city));
create index profiles_goals_idx on public.profiles using gin (goals);
create index profiles_sports_idx on public.profiles using gin (sports);
create index swipes_target_idx on public.swipes (target_id);
create index matches_high_idx on public.matches (user_high, ended_at);
create index messages_history_idx on public.messages (match_id, created_at desc, id desc);
create index messages_sender_idx on public.messages (sender_id);
create index blocks_target_idx on public.blocks (target_id);
create index reports_author_idx on public.reports (author_id);
create index reports_target_idx on public.reports (target_id);

alter table public.profiles enable row level security;
alter table public.swipes enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

revoke all on public.profiles, public.swipes, public.matches, public.messages,
  public.blocks, public.reports from public, anon, authenticated;
grant select on public.profiles, public.matches, public.messages to authenticated;
grant insert (id, match_id, body) on public.messages to authenticated;

create policy own_profile on public.profiles for select to authenticated using (id = auth.uid());

create function tempo_private.blocked(a uuid, b uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (actor_id = a and target_id = b) or (actor_id = b and target_id = a)
  );
$$;

create function tempo_private.can_chat(conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.matches m where m.id = conversation and m.ended_at is null
      and auth.uid() in (m.user_low, m.user_high)
      and not tempo_private.blocked(m.user_low, m.user_high)
  );
$$;

create policy active_matches on public.matches for select to authenticated
  using (ended_at is null and auth.uid() in (user_low, user_high) and tempo_private.can_chat(id));
create policy read_conversation on public.messages for select to authenticated
  using (tempo_private.can_chat(match_id));
create policy send_conversation on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and tempo_private.can_chat(match_id));

create function tempo_private.check_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.matches m
    where m.id = new.match_id and m.ended_at is null
      and auth.uid() in (m.user_low, m.user_high)
      and not tempo_private.blocked(m.user_low, m.user_high)
    for update;
  if not found or new.sender_id is distinct from auth.uid() then
    raise exception 'Rozmowa jest niedostępna.' using errcode = '42501';
  end if;
  new.created_at := clock_timestamp();
  new.body := btrim(new.body, E' \t\n\r\f\013');
  return new;
end;
$$;
create trigger messages_check before insert on public.messages
  for each row execute function tempo_private.check_message();

create function tempo_private.keep_birth_date()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.birth_date is distinct from old.birth_date then
    raise exception 'Daty urodzenia nie można zmienić.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger profiles_keep_birth_date before update on public.profiles
  for each row execute function tempo_private.keep_birth_date();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/jpeg','image/png','image/webp']);

create function public.save_profile(
  p_name text, p_birth_date date, p_city text, p_gender text, p_preferences text[],
  p_goals text[], p_bio text, p_sports text[], p_height smallint, p_weight smallint,
  p_hide_weight boolean, p_avatar text default null
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  old_avatar text;
  requested_avatar text;
begin
  if viewer is null then raise exception 'Zaloguj się.' using errcode = '42501'; end if;
  -- Serialize first profile creation as well as subsequent saves.
  perform 1 from auth.users u where u.id = viewer for update;
  select p.avatar_path into old_avatar from public.profiles p where p.id = viewer for update;
  requested_avatar := coalesce(p_avatar, old_avatar);
  if requested_avatar is null or split_part(requested_avatar, '/', 1) <> viewer::text then
    raise exception 'Dodaj własne zdjęcie.' using errcode = '23514';
  end if;
  perform 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = requested_avatar
    for key share;
  if not found then raise exception 'Nie znaleziono zdjęcia.' using errcode = '23514'; end if;

  insert into public.profiles as p
    (id, display_name, birth_date, city, gender, preferences, goals, bio, sports,
     height_cm, weight_kg, hide_weight, avatar_path)
  values (viewer, btrim(p_name), p_birth_date, btrim(p_city), p_gender, p_preferences, p_goals,
    btrim(p_bio), p_sports, p_height, p_weight, p_hide_weight, requested_avatar)
  on conflict (id) do update set
    display_name = excluded.display_name, birth_date = excluded.birth_date, city = excluded.city,
    gender = excluded.gender, preferences = excluded.preferences, goals = excluded.goals,
    bio = excluded.bio, sports = excluded.sports, height_cm = excluded.height_cm,
    weight_kg = excluded.weight_kg, hide_weight = excluded.hide_weight, avatar_path = excluded.avatar_path;
  return case when old_avatar <> requested_avatar then old_avatar end;
end;
$$;

create function tempo_private.compatible(a public.profiles, b public.profiles)
returns boolean language sql immutable set search_path = '' as $$
  select b.gender = any(a.preferences) and a.gender = any(b.preferences) and a.goals && b.goals;
$$;

create function tempo_private.discoverable(a public.profiles, b public.profiles)
returns boolean language sql stable set search_path = '' as $$
  select a.id <> b.id and tempo_private.compatible(a, b)
    and not tempo_private.blocked(a.id, b.id)
    and not exists (select 1 from public.swipes s where s.actor_id = a.id and s.target_id = b.id)
    and not exists (select 1 from public.matches m
                    where m.user_low = least(a.id,b.id) and m.user_high = greatest(a.id,b.id));
$$;

create function public.discover_cards(
  p_city text default '', p_min_age int default 18, p_max_age int default null,
  p_sports text[] default '{}', p_goals text[] default '{}',
  p_after_score int default null, p_after_id uuid default null
)
returns table (
  id uuid, display_name text, age int, city text, bio text, sports text[], goals text[],
  height_cm smallint, weight_kg smallint, avatar_path text, shared_sports text[],
  shared_goals text[], score int
)
language sql stable security definer set search_path = '' as $$
  select candidate.id, candidate.display_name, years.age, candidate.city, candidate.bio,
    candidate.sports, candidate.goals, candidate.height_cm,
    case when not candidate.hide_weight then candidate.weight_kg end, candidate.avatar_path,
    common.sports, common.goals, cardinality(common.sports)
  from public.profiles me
  cross join public.profiles candidate
  cross join lateral (select extract(year from age(current_date, candidate.birth_date))::int as age) years
  cross join lateral (
    select array(select s from unnest(candidate.sports) s where s = any(me.sports)) as sports,
      array(select g from unnest(candidate.goals) g where g = any(me.goals)) as goals
  ) common
  where me.id = auth.uid() and tempo_private.discoverable(me, candidate)
    and (coalesce(btrim(p_city), '') = '' or lower(candidate.city) = lower(btrim(p_city)))
    and years.age >= greatest(18, p_min_age)
    and (p_max_age is null or years.age <= p_max_age)
    and (coalesce(cardinality(p_sports), 0) = 0 or candidate.sports && p_sports)
    and candidate.goals && case when coalesce(cardinality(p_goals), 0) = 0 then me.goals
      else array(select g from unnest(me.goals) g where g = any(p_goals)) end
    and (p_after_id is null or cardinality(common.sports) < p_after_score
      or (cardinality(common.sports) = p_after_score and candidate.id > p_after_id))
  order by cardinality(common.sports) desc, candidate.id
  limit 10;
$$;

create function tempo_private.lock_profiles(a uuid, b uuid)
returns void language plpgsql set search_path = '' as $$
declare
  locked_count int;
begin
  if a is null or b is null or a = b then
    raise exception 'Profil jest niedostępny.' using errcode = '42501';
  end if;
  perform p.id from public.profiles p where p.id in (a, b) order by p.id for update;
  get diagnostics locked_count = row_count;
  if locked_count <> 2 then raise exception 'Profil jest niedostępny.' using errcode = '42501'; end if;
end;
$$;

create function public.swipe(target uuid, decision text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  low_id uuid := least(viewer, target);
  high_id uuid := greatest(viewer, target);
  previous text;
  pair_id uuid;
begin
  perform tempo_private.lock_profiles(viewer, target);
  if $2 is null or $2 not in ('like','skip') then
    raise exception 'Nieprawidłowa decyzja.' using errcode = '23514';
  end if;
  if tempo_private.blocked(viewer, target) then
    raise exception 'Profil jest niedostępny.' using errcode = '42501';
  end if;

  select s.decision into previous from public.swipes s where s.actor_id = viewer and s.target_id = target;
  if found then
    if previous <> $2 then raise exception 'Ten profil został już oceniony.' using errcode = '23505'; end if;
    select m.id into pair_id from public.matches m
      where m.user_low = low_id and m.user_high = high_id and m.ended_at is null;
    return pair_id;
  end if;

  if exists (select 1 from public.matches m where m.user_low = low_id and m.user_high = high_id)
    or not exists (
      select 1 from public.profiles a, public.profiles b
      where a.id = viewer and b.id = target and tempo_private.compatible(a, b)
    ) then
    raise exception 'Profil nie spełnia już warunków odkrywania.' using errcode = '42501';
  end if;

  insert into public.swipes (actor_id, target_id, decision) values (viewer, target, $2);
  if $2 = 'like' and exists (
    select 1 from public.swipes s where s.actor_id = target and s.target_id = viewer and s.decision = 'like'
  ) then
    insert into public.matches (user_low, user_high) values (low_id, high_id)
      on conflict (user_low, user_high) do nothing returning id into pair_id;
  end if;
  return pair_id;
end;
$$;

create function public.end_match(p_match uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  pair public.matches;
begin
  select m.* into pair from public.matches m
    where m.id = p_match and viewer in (m.user_low, m.user_high);
  if not found then raise exception 'Rozmowa jest niedostępna.' using errcode = '42501'; end if;
  perform tempo_private.lock_profiles(pair.user_low, pair.user_high);
  update public.matches set ended_at = clock_timestamp() where id = p_match and ended_at is null;
end;
$$;

create function public.block_profile(p_target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare viewer uuid := auth.uid();
begin
  perform tempo_private.lock_profiles(viewer, p_target);
  update public.matches set ended_at = clock_timestamp()
    where user_low = least(viewer,p_target) and user_high = greatest(viewer,p_target) and ended_at is null;
  insert into public.blocks (actor_id, target_id) values (viewer, p_target) on conflict do nothing;
end;
$$;

create function public.report_profile(p_target uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare viewer uuid := auth.uid();
begin
  if not exists (
    select 1 from public.profiles a, public.profiles b where a.id = viewer and b.id = p_target
      and (tempo_private.discoverable(a,b)
        or exists (select 1 from public.matches m
                   where m.user_low = least(a.id,b.id) and m.user_high = greatest(a.id,b.id))
        or exists (select 1 from public.swipes s where s.actor_id = a.id and s.target_id = b.id)
        or exists (select 1 from public.blocks s where s.actor_id = a.id and s.target_id = b.id))
  ) then raise exception 'Profil jest niedostępny.' using errcode = '42501'; end if;
  insert into public.reports (author_id, target_id, reason) values (viewer, p_target, btrim(p_reason));
end;
$$;

create function public.active_matches(p_match uuid default null)
returns table (
  id uuid, partner_id uuid, display_name text, avatar_path text,
  shared_sports text[], shared_goals text[], last_message text, activity_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select m.id, partner.id, partner.display_name, partner.avatar_path,
    array(select s from unnest(partner.sports) s where s = any(me.sports)),
    array(select g from unnest(partner.goals) g where g = any(me.goals)),
    latest.body, coalesce(latest.created_at, m.created_at)
  from public.profiles me
  join public.matches m on me.id in (m.user_low, m.user_high) and m.ended_at is null
  join public.profiles partner on partner.id = case when me.id = m.user_low then m.user_high else m.user_low end
  left join lateral (
    select msg.body, msg.created_at from public.messages msg
    where msg.match_id = m.id order by msg.created_at desc, msg.id desc limit 1
  ) latest on true
  where me.id = auth.uid() and not tempo_private.blocked(me.id, partner.id)
    and (p_match is null or m.id = p_match)
  order by coalesce(latest.created_at, m.created_at) desc, m.id;
$$;


create function tempo_private.read_avatar(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    split_part(object_name, '/', 1) = auth.uid()::text
    or exists (
      select 1 from public.profiles me, public.profiles other
      where me.id = auth.uid() and other.avatar_path = object_name
        and (tempo_private.discoverable(me, other)
          or exists (select 1 from public.matches m
            where m.user_low = least(me.id, other.id) and m.user_high = greatest(me.id, other.id)
              and m.ended_at is null and not tempo_private.blocked(me.id, other.id)))
    )
  );
$$;

create function tempo_private.remove_avatar(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select split_part(object_name, '/', 1) = auth.uid()::text
    and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.avatar_path = object_name);
$$;

create policy avatar_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'avatars' and name ~
    ('^' || auth.uid()::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](jpg|png|webp)$')
);
create policy avatar_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and tempo_private.read_avatar(name));
create policy avatar_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and tempo_private.remove_avatar(name));

revoke execute on all functions in schema tempo_private from public, anon, authenticated;
grant execute on function tempo_private.can_chat(uuid), tempo_private.read_avatar(text),
  tempo_private.remove_avatar(text) to authenticated;

revoke execute on function public.save_profile(text,date,text,text,text[],text[],text,text[],smallint,smallint,boolean,text),
  public.discover_cards(text,int,int,text[],text[],int,uuid), public.swipe(uuid,text),
  public.active_matches(uuid), public.block_profile(uuid), public.end_match(uuid),
  public.report_profile(uuid,text) from public, anon, authenticated;
grant execute on function public.save_profile(text,date,text,text,text[],text[],text,text[],smallint,smallint,boolean,text),
  public.discover_cards(text,int,int,text[],text[],int,uuid), public.swipe(uuid,text),
  public.active_matches(uuid), public.block_profile(uuid), public.end_match(uuid),
  public.report_profile(uuid,text) to authenticated;

alter publication supabase_realtime add table public.messages, public.matches;
commit;
