begin;

create function tempo_private.check_password_account_address()
returns trigger language plpgsql set search_path = '' as $$
declare
  password_account boolean;
  internal_address boolean;
begin
  if tg_op = 'UPDATE' then
    -- This app does not offer address changes. Keep each account in its original namespace.
    if new.email is distinct from old.email then
      raise exception 'Zmiana adresu logowania jest niedostępna.' using errcode = '23514';
    end if;
    return new;
  end if;

  password_account := coalesce(new.raw_app_meta_data ->> 'provider' = 'email', false);
  internal_address := coalesce(new.email ~ '^[0-9a-f]{64}@haslo[.]wspolne-tempo[.]invalid$', false);
  if password_account is distinct from internal_address then
    raise exception 'Nieprawidłowy identyfikator konta.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function tempo_private.check_password_account_address() from public, anon, authenticated;

create trigger tempo_check_password_account_address
before insert or update of email on auth.users
for each row execute function tempo_private.check_password_account_address();

commit;
