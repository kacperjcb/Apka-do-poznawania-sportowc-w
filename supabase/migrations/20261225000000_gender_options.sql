begin;

lock table public.profiles in access exclusive mode;

-- Keep any supported choices already made by the account owner.
update public.profiles
set preferences = array(select choice from unnest(preferences) choice where choice in ('woman', 'man'))
where not (preferences <@ array['woman','man'])
  and preferences && array['woman','man'];

-- Existing incompatible profiles stay available to their owners for editing.
-- New and updated rows must use the current options.
alter table public.profiles
  add constraint profiles_supported_gender check (gender in ('woman', 'man')) not valid,
  add constraint profiles_supported_preferences check (
    tempo_private.valid_choices(preferences, array['woman','man'], 1, 2)
  ) not valid;

do $$
begin
  if not exists (select 1 from public.profiles where gender not in ('woman', 'man')) then
    alter table public.profiles validate constraint profiles_supported_gender;
  end if;
  if not exists (select 1 from public.profiles where not (preferences <@ array['woman','man'])) then
    alter table public.profiles validate constraint profiles_supported_preferences;
  end if;
end;
$$;

create or replace function tempo_private.compatible(a public.profiles, b public.profiles)
returns boolean language sql immutable set search_path = '' as $$
  select a.gender in ('woman', 'man') and b.gender in ('woman', 'man')
    and b.gender = any(a.preferences) and a.gender = any(b.preferences)
    and a.goals && b.goals;
$$;

commit;
