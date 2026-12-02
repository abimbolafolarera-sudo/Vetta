-- Creators hear from Vetta automatically: when their Drop entry arrives, and when it's decided.
-- The message lands in their Vetta inbox right away; it's also emailed once email is set up.
create or replace function public.send_user_email(p_user uuid, p_subject text, p_body text) returns void language plpgsql security definer set search_path = public as $$
declare s public.settings; addr text;
begin
  select * into s from public.settings where id = 1;
  select email into addr from public.account_emails where user_id = p_user;
  if addr is null or s.resend_key = '' or s.from_email = '' then return; end if;
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || s.resend_key, 'Content-Type', 'application/json'),
    body := jsonb_build_object('from', s.from_email, 'to', jsonb_build_array(addr), 'subject', p_subject, 'text', p_body)
      || case when s.notify_email <> '' then jsonb_build_object('reply_to', s.notify_email) else '{}'::jsonb end);
exception when others then raise warning 'Vetta email not sent: %', sqlerrm;
end $$;
revoke execute on function public.send_user_email(uuid, text, text) from public, anon, authenticated;

create or replace function public.team_message(p_user uuid, p_subject text, p_body text) returns void language plpgsql security definer set search_path = public as $$
declare team uuid; conv uuid; link text;
begin
  select id into team from public.profiles where role = 'admin' and status = 'active' order by created_at limit 1;
  if team is not null and team <> p_user then
    insert into public.conversations (user_id) values (p_user) on conflict (user_id) do update set last_at = now() returning id into conv;
    insert into public.messages (conversation_id, sender_id, body) values (conv, team, left(p_body, 2000));
  end if;
  select coalesce(nullif(site_url, ''), '') into link from public.settings where id = 1;
  perform public.send_user_email(p_user, p_subject, p_body || case when link <> '' then chr(10) || chr(10) || 'Open Vetta: ' || rtrim(link, '/') || '/inbox' else '' end);
exception when others then raise warning 'Team message not sent: %', sqlerrm;
end $$;
revoke execute on function public.team_message(uuid, text, text) from public, anon, authenticated;

create or replace function public.entry_messages() returns trigger language plpgsql security definer set search_path = public as $$
declare first text;
begin
  select split_part(coalesce(nullif(display_name, ''), 'there'), ' ', 1) into first from public.profiles where id = new.user_id;
  if tg_op = 'INSERT' then
    perform public.team_message(new.user_id, 'We''ve got your ' || new.drop || ' entry',
      'Hi ' || first || ', we''ve got your ' || new.drop || ' entry. Thank you for putting your best work forward.' || chr(10) || chr(10)
      || 'Every entry is reviewed by a person, not a bot. We''ll get back to you here and by email once review is done.' || chr(10) || chr(10)
      || 'While you wait, these all count in your review:' || chr(10)
      || '1. Finish your profile: photo, bio, rates and creator category (Settings).' || chr(10)
      || '2. Post 2 or 3 more of your best videos to your profile. Reviewers watch them too.' || chr(10)
      || '3. Take a paid gig in Earn Now. Great work there gets noticed.' || chr(10)
      || '4. Read how we vet on the About page, so you know exactly what we look for.' || chr(10) || chr(10)
      || 'Questions? Reply here. The Vetta team');
  elsif new.status is distinct from old.status and new.status in ('selected', 'declined') then
    if new.status = 'selected' then
      perform public.team_message(new.user_id, 'You made ' || new.drop,
        'Congratulations ' || first || ', you made ' || new.drop || '.' || chr(10) || chr(10)
        || 'Your profile is now public with the vetted badge, brands can find and book you, and Learn is unlocked for you.' || chr(10) || chr(10)
        || 'Next: make sure your rates and best videos are up to date, then check Earn Now for vetted-only gigs.' || chr(10) || chr(10)
        || 'Welcome to Vetta. The Vetta team');
    else
      perform public.team_message(new.user_id, 'Your ' || new.drop || ' result',
        'Hi ' || first || ', thank you for entering ' || new.drop || '. You weren''t selected this time.' || chr(10) || chr(10)
        || 'That''s not a no forever. Keep taking gigs in Earn Now: strong, on-time work there gets creators invited to the next Drop. Keep posting your best videos to your profile, too.' || chr(10) || chr(10)
        || 'Want feedback on your entry? Reply here. The Vetta team');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists entry_messages on public.entries;
create trigger entry_messages after insert or update of status on public.entries for each row execute function public.entry_messages();
