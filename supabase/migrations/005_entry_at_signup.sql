-- Creators join by entering a Drop: the entry travels with the sign-up and is filed when the account is created.
create or replace function public.entry_from_signup() returns trigger language plpgsql security definer set search_path = public as $$
declare e jsonb := new.raw_user_meta_data->'entry';
begin
  if e is null or jsonb_typeof(e) <> 'object' then return new; end if;
  if not exists (select 1 from public.profiles where id = new.id and role = 'creator') then return new; end if;
  begin
    insert into public.entries (user_id, drop, country, city, region, work_mode, tier, handles, level, niches, formats,
      brands_worked, best_result, showcase_url, showcase_note, work_links, consent_feature, consent_terms)
    values (new.id, left(coalesce(e->>'drop', 'Drop 01'), 40), e->>'country', e->>'city', e->>'region', nullif(e->>'work_mode', ''), nullif(e->>'tier', ''),
      e->>'handles', e->>'level',
      coalesce((select array_agg(x) from jsonb_array_elements_text(e->'niches') x), '{}'),
      coalesce((select array_agg(x) from jsonb_array_elements_text(e->'formats') x), '{}'),
      e->>'brands_worked', e->>'best_result', e->>'showcase_url', e->>'showcase_note', coalesce(e->'work_links', '[]'::jsonb),
      coalesce((e->>'consent_feature')::boolean, false), coalesce((e->>'consent_terms')::boolean, false));
    update public.profiles set city = coalesce(city, e->>'city'), region = coalesce(region, e->>'region'), country = coalesce(country, e->>'country'),
      work_mode = coalesce(work_mode, nullif(e->>'work_mode', '')), tier = coalesce(tier, nullif(e->>'tier', '')),
      niches = case when niches = '{}' then coalesce((select array_agg(x) from jsonb_array_elements_text(e->'niches') x), '{}') else niches end,
      formats = case when formats = '{}' then coalesce((select array_agg(x) from jsonb_array_elements_text(e->'formats') x), '{}') else formats end
      where id = new.id;
  exception when others then raise warning 'Sign-up entry not filed: %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists on_auth_user_entry on auth.users;
create trigger on_auth_user_entry after insert on auth.users for each row execute function public.entry_from_signup();
