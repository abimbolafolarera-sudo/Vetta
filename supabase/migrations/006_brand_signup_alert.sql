-- Tell the team when a brand creates an account.
create or replace function public.alert_new_brand() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'brand' then
    perform public.send_alert('New brand account: ' || coalesce(new.company, new.display_name),
      coalesce(new.company, new.display_name) || ' just created a brand account on Vetta. See Admin > Users.');
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists alert_new_brand on public.profiles;
create trigger alert_new_brand after insert on public.profiles for each row execute function public.alert_new_brand();
