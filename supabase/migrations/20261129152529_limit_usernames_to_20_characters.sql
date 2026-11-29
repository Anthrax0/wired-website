alter table public.profiles
  add constraint profiles_username_max_20 check (char_length(username) <= 20);

create or replace function public.handle_new_wired_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_username text := trim(coalesce(new.raw_user_meta_data ->> 'username', ''));
  v_dob date;
begin
  begin
    v_dob := (new.raw_user_meta_data ->> 'date_of_birth')::date;
  exception when others then
    raise exception 'A valid date of birth is required.';
  end;

  if v_username !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'Username must be 3-20 characters and use letters, numbers, or underscores.';
  end if;

  if v_dob > (current_date - interval '18 years')::date then
    raise exception 'WIRED is for adults aged 18 or older.';
  end if;

  insert into public.profiles (id, username, date_of_birth)
  values (new.id, v_username, v_dob);

  return new;
end;
$function$;
