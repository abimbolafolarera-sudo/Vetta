-- Personal share links (vetta…/enter?ref=tolu) for the people who share Vetta in their communities.
-- The link's ref is saved with the sign-up; Admin sees sign-ups, entries and vetted creators per link.

create table if not exists public.share_links (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,29}$'),
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
alter table public.share_links enable row level security;
drop policy if exists share_links_admin on public.share_links;
create policy share_links_admin on public.share_links for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.referrals (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  slug text not null,
  created_at timestamptz not null default now()
);
alter table public.referrals enable row level security;
drop policy if exists referrals_admin_read on public.referrals;
create policy referrals_admin_read on public.referrals for select using (public.is_admin());

-- Runs after the profile is created (triggers on the same table fire in name order: "created" < "ref").
create or replace function public.referral_from_signup() returns trigger language plpgsql security definer set search_path = public as $$
declare s text := lower(trim(coalesce(new.raw_user_meta_data->>'ref', '')));
begin
  if s ~ '^[a-z0-9][a-z0-9-]{1,29}$' and exists (select 1 from public.profiles where id = new.id) then
    insert into public.referrals (user_id, slug) values (new.id, s) on conflict (user_id) do nothing;
  end if;
  return new;
exception when others then raise warning 'Referral not saved: %', sqlerrm; return new;
end $$;
drop trigger if exists on_auth_user_ref on auth.users;
create trigger on_auth_user_ref after insert on auth.users for each row execute function public.referral_from_signup();

-- Admin: every link (and any ref that arrived without a saved link) with its numbers.
create or replace function public.admin_share_stats()
returns table (slug text, name text, created_at timestamptz, creators bigint, brands bigint, entries bigint, vetted bigint)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query
  with slugs as (
    select l.slug, l.name, l.created_at from public.share_links l
    union
    select r.slug, null::text, min(r.created_at) from public.referrals r where not exists (select 1 from public.share_links l where l.slug = r.slug) group by r.slug
  )
  select s.slug, s.name, s.created_at,
    count(*) filter (where p.role = 'creator'),
    count(*) filter (where p.role = 'brand'),
    count(distinct e.user_id),
    count(*) filter (where p.role = 'creator' and p.vetted)
  from slugs s
  left join public.referrals r on r.slug = s.slug
  left join public.profiles p on p.id = r.user_id
  left join public.entries e on e.user_id = r.user_id
  group by s.slug, s.name, s.created_at
  order by s.created_at desc;
end $$;
revoke execute on function public.admin_share_stats() from public, anon;
grant execute on function public.admin_share_stats() to authenticated;
