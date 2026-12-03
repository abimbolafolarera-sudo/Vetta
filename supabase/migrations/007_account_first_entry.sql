-- Creators now create their account first, then send their Drop entry.
-- 1) The entry form is shorter: "level" is no longer asked.
-- 2) A sent entry fills any blanks on the creator's profile (city, category, niches...).
-- 3) Creators without an entry get a welcome message, then reminders at 24 hours and 72 hours,
--    in their Vetta inbox and by email (once email is set up). They stop as soon as an entry arrives.

alter table public.entries alter column level drop not null;

create or replace function public.entry_fill_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles p set
    city = coalesce(nullif(p.city, ''), left(new.city, 60)),
    country = coalesce(nullif(p.country, ''), left(new.country, 80)),
    location = case when coalesce(p.location, '') = '' then left(concat_ws(', ', nullif(new.city, ''), nullif(new.country, '')), 160) else p.location end,
    work_mode = coalesce(p.work_mode, new.work_mode),
    tier = coalesce(p.tier, new.tier),
    niches = case when coalesce(array_length(p.niches, 1), 0) = 0 then new.niches else p.niches end,
    formats = case when coalesce(array_length(p.formats, 1), 0) = 0 then new.formats else p.formats end
  where p.id = new.user_id;
  return new;
exception when others then raise warning 'Profile not filled from entry: %', sqlerrm; return new;
end $$;
drop trigger if exists entry_fill_profile on public.entries;
create trigger entry_fill_profile after insert on public.entries for each row execute function public.entry_fill_profile();

create table if not exists public.entry_nudges (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  stage smallint not null default 0,
  last_at timestamptz not null default now()
);
alter table public.entry_nudges enable row level security; -- no policies: only the server touches it

create or replace function public.send_entry_nudges() returns integer language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; first text; drop_name text := 'Drop 01'; subj text; body text;
begin
  for r in
    select p.id, p.display_name, p.created_at, coalesce(x.stage, 0) as stage
    from public.profiles p
    left join public.entry_nudges x on x.user_id = p.id
    where p.role = 'creator' and p.status = 'active' and not p.vetted
      and p.created_at > now() - interval '14 days'
      and not exists (select 1 from public.entries e where e.user_id = p.id)
      and ((coalesce(x.stage, 0) = 0 and p.created_at < now() - interval '2 minutes')
        or (x.stage = 1 and p.created_at < now() - interval '24 hours')
        or (x.stage = 2 and p.created_at < now() - interval '72 hours'))
    order by p.created_at limit 100
  loop
    first := split_part(coalesce(nullif(r.display_name, ''), 'there'), ' ', 1);
    if r.stage = 0 then
      subj := 'Welcome to Vetta. One step left';
      body := 'Hi ' || first || ', welcome to Vetta.' || chr(10) || chr(10)
        || 'Your account is ready, but your profile stays hidden until you send your ' || drop_name || ' entry.' || chr(10) || chr(10)
        || 'It takes about 5 minutes, in two short steps:' || chr(10)
        || '1. A little about you: city, handles, category, niches.' || chr(10)
        || '2. Your entry: a Google Drive link to your creative video portfolio, made your way, plus one link to past work.' || chr(10) || chr(10)
        || 'New to brand work? You can still enter. Make something original that shows how you think. Creativity is what we look for first.' || chr(10) || chr(10)
        || 'Open Vetta and tap "Finish my entry". Questions? Reply here. The Vetta team';
    elsif r.stage = 1 then
      subj := 'Your Vetta profile is still hidden';
      body := 'Hi ' || first || ', quick one: your ' || drop_name || ' entry isn''t in yet, so brands can''t see you.' || chr(10) || chr(10)
        || 'Your progress is saved. Open Vetta, tap "Finish my entry", paste your Google Drive link and send. Every entry is reviewed by a person.' || chr(10) || chr(10)
        || 'Stuck on the video? It doesn''t have to be long or polished. Show your best work, your style and how you think. The Vetta team';
    else
      subj := 'Your ' || drop_name || ' spot is waiting';
      body := 'Hi ' || first || ', this is our last reminder about your ' || drop_name || ' entry.' || chr(10) || chr(10)
        || 'Creators who make it get a public profile with the Vetta badge, and brands can find and book them. Getting in starts with one video, made your way.' || chr(10) || chr(10)
        || 'Open Vetta and tap "Finish my entry" whenever you''re ready. If something is stopping you, reply here and tell us. The Vetta team';
    end if;
    perform public.team_message(r.id, subj, body);
    insert into public.entry_nudges (user_id, stage, last_at) values (r.id, r.stage + 1, now())
      on conflict (user_id) do update set stage = excluded.stage, last_at = now();
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.send_entry_nudges() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('vetta-entry-nudges', '*/5 * * * *', 'select public.send_entry_nudges()');
exception when others then raise warning 'Entry reminder schedule not set: %', sqlerrm;
end $$;
