-- =====================================================================
-- RELATIONSHIP COURT — complete database setup for Supabase
-- Run this ONCE on a NEW Supabase project (SQL Editor → New query → Run).
--
-- Contents:
--   1. Tables (profiles, cases, case_participants, invitations, statements,
--      replies, evidence, settlement_proposals, settlement_responses,
--      notifications, case_activity, reports)
--   2. Helper functions used by security policies
--   3. Integrity triggers (immutability of submitted statements, rules)
--   4. Activity + notification triggers
--   5. RPC functions (create case, invitations, settlement, leave, delete)
--   6. Row Level Security policies for every table
--   7. Privileges (nothing is readable by anonymous visitors)
--   8. Private storage buckets + storage policies
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null check (char_length(btrim(display_name)) between 1 and 60),
  avatar_path   text check (avatar_path is null or char_length(avatar_path) <= 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.cases (
  id              uuid primary key default gen_random_uuid(),
  created_by      uuid references public.profiles (id) on delete set null,
  title           text not null check (char_length(btrim(title)) between 3 and 120),
  description     text not null default '' check (char_length(description) <= 500),
  category        text not null check (category in (
                    'miscommunication','trust','time_attention','expectations',
                    'emotional_hurt','arguments','boundaries','apologies','other')),
  incident_period text not null default '' check (char_length(incident_period) <= 80),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index cases_created_by_idx on public.cases (created_by);

create table public.case_participants (
  id               uuid primary key default gen_random_uuid(),
  case_id          uuid not null references public.cases (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  role             text not null check (role in ('creator','partner')),
  joined_at        timestamptz not null default now(),
  left_at          timestamptz,
  ready_for_finals boolean not null default false,
  unique (case_id, user_id),
  unique (case_id, role)
);
create index case_participants_user_idx on public.case_participants (user_id) where left_at is null;

create table public.invitations (
  id            uuid primary key default gen_random_uuid(),
  case_id       uuid not null references public.cases (id) on delete cascade,
  created_by    uuid references public.profiles (id) on delete cascade,
  code_hash     text not null unique,
  invitee_email text check (invitee_email is null or invitee_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status        text not null default 'pending'
                  check (status in ('pending','accepted','declined','revoked')),
  expires_at    timestamptz not null,
  accepted_by   uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  responded_at  timestamptz
);
create unique index invitations_one_pending_per_case on public.invitations (case_id) where status = 'pending';
create index invitations_email_idx on public.invitations (lower(invitee_email)) where status = 'pending';

create table public.statements (
  id           uuid primary key default gen_random_uuid(),
  case_id      uuid not null references public.cases (id) on delete cascade,
  author_id    uuid not null references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('initial','response','rebuttal','final')),
  body         text not null default '' check (char_length(body) <= 20000),
  sections     jsonb not null default '{}'::jsonb
                 check (jsonb_typeof(sections) = 'object' and pg_column_size(sections) < 60000),
  status       text not null default 'draft' check (status in ('draft','submitted')),
  submitted_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index statements_one_per_kind on public.statements (case_id, author_id, kind)
  where kind in ('initial','response','final');
create index statements_case_idx on public.statements (case_id, created_at);

create table public.replies (
  id              uuid primary key default gen_random_uuid(),
  case_id         uuid not null references public.cases (id) on delete cascade,
  statement_id    uuid not null references public.statements (id) on delete cascade,
  parent_reply_id uuid references public.replies (id) on delete cascade,
  author_id       uuid not null references public.profiles (id) on delete cascade,
  kind            text not null default 'reply' check (kind in ('reply','clarification','question')),
  body            text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at      timestamptz not null default now()
);
create index replies_case_idx on public.replies (case_id, created_at);
create index replies_statement_idx on public.replies (statement_id);

create table public.evidence (
  id           uuid primary key default gen_random_uuid(),
  case_id      uuid not null references public.cases (id) on delete cascade,
  uploaded_by  uuid not null references public.profiles (id) on delete cascade,
  statement_id uuid references public.statements (id) on delete set null,
  kind         text not null check (kind in ('file','note')),
  title        text not null check (char_length(btrim(title)) between 1 and 120),
  note         text not null default '' check (char_length(note) <= 2000),
  storage_path text unique check (storage_path is null or char_length(storage_path) <= 400),
  file_name    text check (file_name is null or char_length(file_name) <= 200),
  mime_type    text,
  size_bytes   integer,
  created_at   timestamptz not null default now(),
  constraint evidence_kind_shape check (
    (kind = 'note' and storage_path is null and file_name is null and mime_type is null and size_bytes is null)
    or
    (kind = 'file' and storage_path is not null and file_name is not null
      and size_bytes between 1 and 10485760
      and mime_type in ('image/jpeg','image/png','image/webp','image/gif','image/heic',
                        'application/pdf','text/plain',
                        'application/msword',
                        'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      and file_name !~* '\.(exe|bat|cmd|com|msi|sh|bash|ps1|apk|app|dmg|jar|js|vbs|scr|dll|bin|run|html?|svg)$')
  )
);
create index evidence_case_idx on public.evidence (case_id, created_at);

create table public.settlement_proposals (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.cases (id) on delete cascade,
  proposed_by uuid references public.profiles (id) on delete set null,
  option      text not null check (option in
                ('reconciliation','more_discussion','take_time','closure','not_ready')),
  conditions  text not null default '' check (char_length(conditions) <= 3000),
  status      text not null default 'pending' check (status in ('pending','accepted','declined','withdrawn')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index settlement_one_pending_per_case on public.settlement_proposals (case_id) where status = 'pending';
create index settlement_case_idx on public.settlement_proposals (case_id, created_at);

create table public.settlement_responses (
  id           uuid primary key default gen_random_uuid(),
  proposal_id  uuid not null references public.settlement_proposals (id) on delete cascade,
  case_id      uuid not null references public.cases (id) on delete cascade,
  responder_id uuid not null references public.profiles (id) on delete cascade,
  decision     text not null check (decision in ('accept','decline')),
  note         text not null default '' check (char_length(note) <= 2000),
  created_at   timestamptz not null default now(),
  unique (proposal_id, responder_id)
);
create index settlement_responses_case_idx on public.settlement_responses (case_id);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  case_id    uuid references public.cases (id) on delete cascade,
  type       text not null,
  title      text not null,
  body       text not null default '',
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.case_activity (
  id         uuid primary key default gen_random_uuid(),
  case_id    uuid not null references public.cases (id) on delete cascade,
  actor_id   uuid references public.profiles (id) on delete set null,
  event_type text not null,
  summary    text not null,
  created_at timestamptz not null default now()
);
create index case_activity_case_idx on public.case_activity (case_id, created_at);

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid references public.cases (id) on delete set null,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('case','statement','reply','evidence','user')),
  target_id   uuid,
  reason      text not null check (reason in ('harassment','threats','explicit','privacy','self_harm','other')),
  details     text not null default '' check (char_length(details) <= 2000),
  status      text not null default 'open' check (status in ('open','reviewed','closed')),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. HELPER FUNCTIONS (used inside policies; SECURITY DEFINER avoids
--    recursive policy evaluation; they only reveal facts about the caller)
-- ---------------------------------------------------------------------

create or replace function public.safe_uuid(p text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

create or replace function public.is_case_participant(p_case uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.case_participants cp
    where cp.case_id = p_case and cp.user_id = (select auth.uid()) and cp.left_at is null);
$$;

create or replace function public.my_case_role(p_case uuid)
returns text language sql stable security definer set search_path = '' as $$
  select cp.role from public.case_participants cp
  where cp.case_id = p_case and cp.user_id = (select auth.uid()) and cp.left_at is null;
$$;

-- true when the caller is an active participant in a case the other user is (or was) part of
create or replace function public.shares_case_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.case_participants me
    join public.case_participants other on other.case_id = me.case_id
    where me.user_id = (select auth.uid()) and me.left_at is null and other.user_id = p_user);
$$;

create or replace function public.case_is_resolved(p_case uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.settlement_proposals sp
    where sp.case_id = p_case and sp.status = 'accepted' and sp.option in ('reconciliation','closure'));
$$;

-- Records a timeline event and notifies every OTHER active participant.
-- true once the caller has submitted their own final statement in the case
create or replace function public.has_submitted_final(p_case uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.statements s
    where s.case_id = p_case and s.author_id = (select auth.uid())
      and s.kind = 'final' and s.status = 'submitted');
$$;

create or replace function public.log_case_event(
  p_case uuid, p_actor uuid, p_type text, p_summary text,
  p_notify_title text default null, p_notify_body text default '', p_link text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.cases where id = p_case) then
    return;
  end if;
  insert into public.case_activity (case_id, actor_id, event_type, summary)
  values (p_case, p_actor, p_type, p_summary);
  update public.cases set updated_at = now() where id = p_case;
  if p_notify_title is not null then
    insert into public.notifications (user_id, case_id, type, title, body, link)
    select cp.user_id, p_case, p_type, p_notify_title, coalesce(p_notify_body, ''),
           coalesce(p_link, '/cases/' || p_case::text)
    from public.case_participants cp
    where cp.case_id = p_case and cp.left_at is null and cp.user_id is distinct from p_actor;
  end if;
end $$;

create or replace function public.display_name_of(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select display_name from public.profiles where id = p_user), 'A participant');
$$;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 3. INTEGRITY TRIGGERS
-- ---------------------------------------------------------------------

-- New auth user → profile (+ notify about invitations addressed to this email)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
begin
  v_name := left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60);
  if v_name = '' then
    v_name := left(split_part(coalesce(new.email, 'Member'), '@', 1), 60);
  end if;
  if v_name = '' then v_name := 'Member'; end if;
  insert into public.profiles (id, display_name) values (new.id, v_name);

  insert into public.notifications (user_id, case_id, type, title, body, link)
  select new.id, null, 'invitation', 'You have a case invitation',
         public.display_name_of(i.created_by) || ' invited you to join a private case.',
         '/invite?id=' || i.id::text
  from public.invitations i
  where i.status = 'pending' and i.expires_at > now()
    and lower(i.invitee_email) = lower(new.email);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Cases: metadata is frozen once the partner has joined (prevents quiet re-framing)
create or replace function public.cases_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.created_by is distinct from old.created_by and new.created_by is not null then
    raise exception 'The case creator cannot be changed';
  end if;
  if (new.title, new.description, new.category, new.incident_period)
       is distinct from (old.title, old.description, old.category, old.incident_period)
     and exists (select 1 from public.case_participants
                 where case_id = old.id and role = 'partner') then
    raise exception 'Case details cannot be changed after your partner has joined';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger cases_guard before update on public.cases
  for each row execute function public.cases_guard();

-- Statements: who may write what, and submitted statements are permanent.
create or replace function public.statements_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_role text;
  v_key text;
  v_allowed text[];
  v_val jsonb;
  v_has_content boolean := false;
begin
  if tg_op = 'UPDATE' then
    if old.status = 'submitted' then
      raise exception 'Submitted statements are part of the record and cannot be edited';
    end if;
    if new.case_id <> old.case_id or new.author_id <> old.author_id or new.kind <> old.kind then
      raise exception 'Statement ownership and type cannot be changed';
    end if;
  end if;

  if new.author_id is distinct from (select auth.uid()) then
    raise exception 'You can only write your own statements';
  end if;

  v_role := public.my_case_role(new.case_id);
  if v_role is null then
    raise exception 'You are not an active participant in this case';
  end if;
  if public.case_is_resolved(new.case_id) then
    raise exception 'This case has been settled and is now read-only';
  end if;

  if new.kind = 'initial' and v_role <> 'creator' then
    raise exception 'Only the person who opened the case writes the initial statement';
  elsif new.kind = 'response' then
    if v_role <> 'partner' then
      raise exception 'Only the invited partner writes the response';
    end if;
    if not exists (select 1 from public.statements s where s.case_id = new.case_id
                   and s.kind = 'initial' and s.status = 'submitted') then
      raise exception 'The initial statement has not been submitted yet';
    end if;
  elsif new.kind = 'rebuttal' then
    if not exists (select 1 from public.statements s where s.case_id = new.case_id
                   and s.kind = 'response' and s.status = 'submitted') then
      raise exception 'Further statements open after the partner response is submitted';
    end if;
  elsif new.kind = 'final' then
    if (select count(*) from public.case_participants cp
        where cp.case_id = new.case_id and cp.left_at is null and cp.ready_for_finals) < 2 then
      raise exception 'Final statements open once both of you mark the discussion as complete';
    end if;
  end if;

  -- validate structured sections
  v_allowed := case new.kind
    when 'final'    then array['understand','responsibility','change','need','willing']
    when 'response' then array['perspective','misunderstandings','hurt','wish_understood']
    else array[]::text[] end;
  for v_key, v_val in select key, value from jsonb_each(new.sections) loop
    if not (v_key = any (v_allowed)) then
      raise exception 'Unknown statement section: %', v_key;
    end if;
    if jsonb_typeof(v_val) <> 'string' or char_length(v_val #>> '{}') > 5000 then
      raise exception 'Each section must be text of at most 5000 characters';
    end if;
    if char_length(btrim(v_val #>> '{}')) > 0 then v_has_content := true; end if;
  end loop;

  if new.status = 'submitted' then
    if new.kind = 'final' then
      if not v_has_content then
        raise exception 'Please write at least one section before submitting';
      end if;
    elsif char_length(btrim(new.body)) < 10 then
      raise exception 'A statement needs at least 10 characters before it can be submitted';
    end if;
    new.submitted_at := now();
  else
    new.submitted_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger statements_guard before insert or update on public.statements
  for each row execute function public.statements_guard();

create or replace function public.statements_block_submitted_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Cascades from account/case deletion are allowed (they run as the table owner path
  -- with no direct user statement); a direct user delete of a submitted statement is not.
  if old.status = 'submitted' and pg_trigger_depth() = 1
     and exists (select 1 from public.cases where id = old.case_id)
     and exists (select 1 from public.profiles where id = old.author_id) then
    raise exception 'Submitted statements cannot be deleted';
  end if;
  return old;
end $$;

create trigger statements_block_delete before delete on public.statements
  for each row execute function public.statements_block_submitted_delete();

-- Replies must point at a submitted statement in the same case.
create or replace function public.replies_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.author_id is distinct from (select auth.uid()) then
    raise exception 'You can only post your own replies';
  end if;
  if not exists (select 1 from public.statements s where s.id = new.statement_id
                 and s.case_id = new.case_id and s.status = 'submitted') then
    raise exception 'You can only reply to a submitted statement in this case';
  end if;
  if new.parent_reply_id is not null and not exists (
       select 1 from public.replies r where r.id = new.parent_reply_id
       and r.statement_id = new.statement_id) then
    raise exception 'Reply thread mismatch';
  end if;
  if public.case_is_resolved(new.case_id) then
    raise exception 'This case has been settled and is now read-only';
  end if;
  new.created_at := now();
  return new;
end $$;

create trigger replies_guard before insert on public.replies
  for each row execute function public.replies_guard();

-- Evidence files must live in the uploader's folder of this case.
create or replace function public.evidence_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.uploaded_by is distinct from (select auth.uid()) then
    raise exception 'You can only add your own evidence';
  end if;
  if new.kind = 'file' and new.storage_path not like (new.case_id::text || '/' || new.uploaded_by::text || '/%') then
    raise exception 'Invalid evidence file location';
  end if;
  if new.statement_id is not null and not exists (
       select 1 from public.statements s where s.id = new.statement_id and s.case_id = new.case_id) then
    raise exception 'Linked statement is not part of this case';
  end if;
  if public.case_is_resolved(new.case_id) then
    raise exception 'This case has been settled and is now read-only';
  end if;
  new.created_at := now();
  return new;
end $$;

create trigger evidence_guard before insert on public.evidence
  for each row execute function public.evidence_guard();

-- When nobody is left in a case, the case and everything in it is deleted.
create or replace function public.participants_after_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_case uuid := coalesce(new.case_id, old.case_id);
begin
  if not exists (select 1 from public.cases where id = v_case) then
    return null;
  end if;
  if not exists (select 1 from public.case_participants
                 where case_id = v_case and left_at is null) then
    delete from public.cases where id = v_case;
    return null;
  end if;
  if tg_op = 'DELETE' then
    perform public.log_case_event(v_case, null, 'participant_removed',
      'A participant deleted their account and left the case',
      'A participant has left', 'The other participant deleted their account. Their contributions were removed.');
  end if;
  return null;
end $$;

create trigger participants_after_change
  after update of left_at or delete on public.case_participants
  for each row execute function public.participants_after_change();

-- ---------------------------------------------------------------------
-- 4. ACTIVITY + NOTIFICATION TRIGGERS
-- ---------------------------------------------------------------------

create or replace function public.statements_after_submit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text := public.display_name_of(new.author_id);
  v_label text;
  v_type text;
begin
  if new.status <> 'submitted' or (tg_op = 'UPDATE' and old.status = 'submitted') then
    return null;
  end if;
  v_label := case new.kind
    when 'initial' then 'initial statement'
    when 'response' then 'response'
    when 'rebuttal' then 'further statement'
    else 'final statement' end;
  v_type := case new.kind when 'final' then 'final_statement'
    when 'response' then 'response_submitted' else 'statement_submitted' end;
  perform public.log_case_event(new.case_id, new.author_id, v_type,
    v_name || ' submitted their ' || v_label,
    v_name || ' submitted their ' || v_label,
    'Open the case to read it when you are ready.',
    '/cases/' || new.case_id::text || case when new.kind = 'final' then '/final' else '/discussion' end);
  return null;
end $$;

create trigger statements_after_submit after insert or update of status on public.statements
  for each row execute function public.statements_after_submit();

create or replace function public.replies_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text := public.display_name_of(new.author_id);
  v_word text := case new.kind when 'question' then 'asked a question'
                 when 'clarification' then 'added a clarification' else 'replied' end;
begin
  perform public.log_case_event(new.case_id, new.author_id, 'reply',
    v_name || ' ' || v_word, v_name || ' ' || v_word,
    left(new.body, 140), '/cases/' || new.case_id::text || '/discussion');
  return null;
end $$;

create trigger replies_after_insert after insert on public.replies
  for each row execute function public.replies_after_insert();

create or replace function public.evidence_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_case_event(new.case_id, new.uploaded_by, 'evidence_added',
    public.display_name_of(new.uploaded_by) || ' added supporting material',
    public.display_name_of(new.uploaded_by) || ' added supporting material',
    new.title, '/cases/' || new.case_id::text || '/evidence');
  return null;
end $$;

create trigger evidence_after_insert after insert on public.evidence
  for each row execute function public.evidence_after_insert();

-- ---------------------------------------------------------------------
-- 5. RPC FUNCTIONS (the only way to perform multi-step actions)
-- ---------------------------------------------------------------------

create or replace function public.require_user()
returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'Please sign in first'; end if;
  return v;
end $$;

create or replace function public.normalize_invite_code(p_code text)
returns text language sql immutable set search_path = '' as $$
  select translate(regexp_replace(upper(coalesce(p_code, '')), '[^0-9A-Z]', '', 'g'), 'OIL', '011');
$$;

create or replace function public.create_case(
  p_title text, p_description text, p_category text, p_incident_period text,
  p_body text, p_submit boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_case uuid;
begin
  insert into public.cases (created_by, title, description, category, incident_period)
  values (v_uid, btrim(p_title), coalesce(btrim(p_description), ''), p_category,
          coalesce(btrim(p_incident_period), ''))
  returning id into v_case;
  insert into public.case_participants (case_id, user_id, role) values (v_case, v_uid, 'creator');
  perform public.log_case_event(v_case, v_uid, 'case_created',
    public.display_name_of(v_uid) || ' opened the case');
  insert into public.statements (case_id, author_id, kind, body, status)
  values (v_case, v_uid, 'initial', coalesce(p_body, ''),
          case when p_submit then 'submitted' else 'draft' end);
  return v_case;
end $$;

create or replace function public.create_invitation(
  p_case uuid, p_invitee_email text default null, p_valid_days integer default 7)
returns table (invitation_id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; -- 32 chars (Crockford)
  v_bytes bytea;
  v_raw text := '';
  v_idx int;
  v_email text := nullif(lower(btrim(coalesce(p_invitee_email, ''))), '');
  v_inv uuid;
  v_exp timestamptz;
  v_target uuid;
begin
  if public.my_case_role(p_case) is distinct from 'creator' then
    raise exception 'Only the person who opened the case can invite a partner';
  end if;
  if exists (select 1 from public.case_participants where case_id = p_case and role = 'partner') then
    raise exception 'A partner has already joined this case';
  end if;
  if not exists (select 1 from public.statements where case_id = p_case and kind = 'initial'
                 and status = 'submitted') then
    raise exception 'Submit your initial statement before inviting your partner';
  end if;
  if p_valid_days is null or p_valid_days < 1 or p_valid_days > 30 then
    raise exception 'Invitations can be valid for 1 to 30 days';
  end if;
  if v_email is not null and v_email = lower((select email from auth.users where id = v_uid)) then
    raise exception 'You cannot invite yourself';
  end if;

  update public.invitations set status = 'revoked', responded_at = now()
  where case_id = p_case and status = 'pending';

  -- 12 symbols x 5 bits = 60 bits from a cryptographically secure source
  -- (gen_random_uuid uses pg_strong_random; bytes 6 and 8 carry version bits and are skipped)
  v_bytes := uuid_send(gen_random_uuid());
  foreach v_idx in array array[0,1,2,3,4,5,9,10,11,12,13,14] loop
    v_raw := v_raw || substr(v_alphabet, (get_byte(v_bytes, v_idx) & 31) + 1, 1);
  end loop;

  v_exp := now() + make_interval(days => p_valid_days);
  insert into public.invitations (case_id, created_by, code_hash, invitee_email, expires_at)
  values (p_case, v_uid, encode(sha256(convert_to(v_raw, 'UTF8')), 'hex'), v_email, v_exp)
  returning id into v_inv;

  perform public.log_case_event(p_case, v_uid, 'invitation_sent',
    public.display_name_of(v_uid) || ' created an invitation');

  if v_email is not null then
    select u.id into v_target from auth.users u where lower(u.email) = v_email limit 1;
    if v_target is not null then
      insert into public.notifications (user_id, case_id, type, title, body, link)
      values (v_target, null, 'invitation', 'You have a case invitation',
              public.display_name_of(v_uid) || ' invited you to join a private case.',
              '/invite?id=' || v_inv::text);
    end if;
  end if;

  return query select v_inv, substr(v_raw,1,4) || '-' || substr(v_raw,5,4) || '-' || substr(v_raw,9,4), v_exp;
end $$;

-- Finds an invitation by code OR (for email invitations) by id. Internal helper.
create or replace function public.find_invitation(p_code text, p_invitation_id uuid)
returns public.invitations language plpgsql stable security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_email text := lower((select email from auth.users where id = auth.uid()));
begin
  if p_code is not null and char_length(public.normalize_invite_code(p_code)) = 12 then
    select * into v_inv from public.invitations
    where code_hash = encode(sha256(convert_to(public.normalize_invite_code(p_code), 'UTF8')), 'hex');
  elsif p_invitation_id is not null then
    select * into v_inv from public.invitations
    where id = p_invitation_id and invitee_email is not null and lower(invitee_email) = v_email;
  end if;
  if v_inv.id is null then
    raise exception 'Invitation not found. Check the code or ask for a new invitation.';
  end if;
  if v_inv.invitee_email is not null and lower(v_inv.invitee_email) <> v_email then
    raise exception 'This invitation was addressed to a different email address. Sign in with that address.';
  end if;
  return v_inv;
end $$;

create or replace function public.get_invitation(p_code text default null, p_invitation_id uuid default null)
returns table (invitation_id uuid, inviter_name text, case_title text, category text,
               status text, expires_at timestamptz, is_own_case boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_inv public.invitations := public.find_invitation(p_code, p_invitation_id);
begin
  return query
  select v_inv.id, public.display_name_of(v_inv.created_by), c.title, c.category,
         case when v_inv.status = 'pending' and v_inv.expires_at <= now() then 'expired' else v_inv.status end,
         v_inv.expires_at,
         exists (select 1 from public.case_participants cp where cp.case_id = c.id and cp.user_id = v_uid)
  from public.cases c where c.id = v_inv.case_id;
end $$;

create or replace function public.accept_invitation(p_code text default null, p_invitation_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_inv public.invitations := public.find_invitation(p_code, p_invitation_id);
begin
  if v_inv.status <> 'pending' then
    raise exception 'This invitation is no longer active (%).', v_inv.status;
  end if;
  if v_inv.expires_at <= now() then
    raise exception 'This invitation has expired. Ask for a new one.';
  end if;
  if exists (select 1 from public.case_participants where case_id = v_inv.case_id and user_id = v_uid) then
    raise exception 'You are already part of this case';
  end if;
  if exists (select 1 from public.case_participants where case_id = v_inv.case_id and role = 'partner') then
    raise exception 'A partner has already joined this case';
  end if;
  if not exists (select 1 from public.case_participants where case_id = v_inv.case_id
                 and role = 'creator' and left_at is null) then
    raise exception 'This case is no longer active';
  end if;

  update public.invitations set status = 'accepted', accepted_by = v_uid, responded_at = now()
  where id = v_inv.id;
  insert into public.case_participants (case_id, user_id, role) values (v_inv.case_id, v_uid, 'partner');
  update public.notifications set read_at = now()
  where user_id = v_uid and type = 'invitation' and link = '/invite?id=' || v_inv.id::text;
  perform public.log_case_event(v_inv.case_id, v_uid, 'invitation_accepted',
    public.display_name_of(v_uid) || ' accepted the invitation and joined',
    public.display_name_of(v_uid) || ' accepted your invitation',
    'They can now read your statement and respond in their own time.');
  return v_inv.case_id;
end $$;

create or replace function public.decline_invitation(p_code text default null, p_invitation_id uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_inv public.invitations := public.find_invitation(p_code, p_invitation_id);
begin
  if v_inv.status <> 'pending' then
    raise exception 'This invitation is no longer active (%).', v_inv.status;
  end if;
  update public.invitations set status = 'declined', responded_at = now() where id = v_inv.id;
  update public.notifications set read_at = now()
  where user_id = v_uid and type = 'invitation' and link = '/invite?id=' || v_inv.id::text;
  perform public.log_case_event(v_inv.case_id, v_uid, 'invitation_declined',
    'The invitation was declined', 'Your invitation was declined',
    'Participation is always voluntary. You can keep your statement as a private record.');
end $$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_case uuid;
begin
  select case_id into v_case from public.invitations where id = p_invitation_id and status = 'pending';
  if v_case is null or public.my_case_role(v_case) is distinct from 'creator' then
    raise exception 'Invitation not found';
  end if;
  update public.invitations set status = 'revoked', responded_at = now() where id = p_invitation_id;
  perform public.log_case_event(v_case, v_uid, 'invitation_revoked', 'The invitation was cancelled');
end $$;

create or replace function public.my_pending_invitations()
returns table (invitation_id uuid, inviter_name text, case_title text, created_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, public.display_name_of(i.created_by), c.title, i.created_at, i.expires_at
  from public.invitations i join public.cases c on c.id = i.case_id
  where i.status = 'pending' and i.expires_at > now()
    and i.invitee_email is not null
    and lower(i.invitee_email) = lower((select email from auth.users where id = auth.uid()))
  order by i.created_at desc;
$$;

create or replace function public.set_ready_for_finals(p_case uuid, p_ready boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_name text := public.display_name_of(v_uid);
begin
  if public.my_case_role(p_case) is null then raise exception 'Case not found'; end if;
  if not exists (select 1 from public.statements where case_id = p_case and kind = 'response'
                 and status = 'submitted') then
    raise exception 'The discussion opens after the partner response is submitted';
  end if;
  if exists (select 1 from public.statements where case_id = p_case and kind = 'final'
             and status = 'submitted') and not p_ready then
    raise exception 'Final statements have already started';
  end if;
  update public.case_participants set ready_for_finals = p_ready
  where case_id = p_case and user_id = v_uid and ready_for_finals <> p_ready;
  if not found then return; end if;

  if p_ready then
    if (select count(*) from public.case_participants
        where case_id = p_case and left_at is null and ready_for_finals) = 2 then
      perform public.log_case_event(p_case, v_uid, 'discussion_completed',
        'Both participants marked the discussion as complete',
        'Final statements are open',
        'You have both finished the discussion. You can write your final statement when ready.',
        '/cases/' || p_case::text || '/final');
      insert into public.notifications (user_id, case_id, type, title, body, link)
      values (v_uid, p_case, 'discussion_completed', 'Final statements are open',
              'You have both finished the discussion. You can write your final statement when ready.',
              '/cases/' || p_case::text || '/final');
    else
      perform public.log_case_event(p_case, v_uid, 'ready_for_finals',
        v_name || ' is ready to move to final statements',
        v_name || ' is ready to move to final statements',
        'There is no rush — continue the discussion as long as you need.');
    end if;
  else
    perform public.log_case_event(p_case, v_uid, 'not_ready_for_finals',
      v_name || ' wants to continue the discussion');
  end if;
end $$;

create or replace function public.propose_settlement(p_case uuid, p_option text, p_conditions text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_id uuid;
  v_label text;
begin
  if public.my_case_role(p_case) is null then raise exception 'Case not found'; end if;
  if public.case_is_resolved(p_case) then raise exception 'This case is already settled'; end if;
  if (select count(*) from public.case_participants where case_id = p_case and left_at is null) < 2 then
    raise exception 'Both participants must be in the case to propose a settlement';
  end if;
  if (select count(*) from public.statements where case_id = p_case and kind = 'final'
      and status = 'submitted') < 2 then
    raise exception 'Settlement opens after both final statements are submitted';
  end if;
  if exists (select 1 from public.settlement_proposals where case_id = p_case and status = 'pending') then
    raise exception 'There is already a proposal waiting for a response';
  end if;
  v_label := case p_option
    when 'reconciliation' then 'Mutual Reconciliation'
    when 'more_discussion' then 'Need More Discussion'
    when 'take_time' then 'Take Some Time'
    when 'closure' then 'Respectful Closure'
    when 'not_ready' then 'Not Ready to Decide'
    else null end;
  if v_label is null then raise exception 'Unknown settlement option'; end if;

  insert into public.settlement_proposals (case_id, proposed_by, option, conditions)
  values (p_case, v_uid, p_option, coalesce(btrim(p_conditions), ''))
  returning id into v_id;
  insert into public.settlement_responses (proposal_id, case_id, responder_id, decision, note)
  values (v_id, p_case, v_uid, 'accept', 'Proposed by this participant');
  perform public.log_case_event(p_case, v_uid, 'settlement_proposed',
    public.display_name_of(v_uid) || ' proposed: ' || v_label,
    public.display_name_of(v_uid) || ' shared a settlement proposal',
    'Proposal: ' || v_label || '. You are free to accept, decline, or take your time.',
    '/cases/' || p_case::text || '/settlement');
  return v_id;
end $$;

create or replace function public.respond_settlement(p_proposal uuid, p_decision text, p_note text default '')
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_prop public.settlement_proposals;
  v_accepts int;
  v_status text;
begin
  select * into v_prop from public.settlement_proposals where id = p_proposal for update;
  if v_prop.id is null or public.my_case_role(v_prop.case_id) is null then
    raise exception 'Proposal not found';
  end if;
  if v_prop.status <> 'pending' then raise exception 'This proposal is no longer open'; end if;
  if v_prop.proposed_by = v_uid then raise exception 'You made this proposal; you can withdraw it instead'; end if;
  if p_decision not in ('accept','decline') then raise exception 'Choose accept or decline'; end if;

  insert into public.settlement_responses (proposal_id, case_id, responder_id, decision, note)
  values (p_proposal, v_prop.case_id, v_uid, p_decision, coalesce(btrim(p_note), ''));

  if p_decision = 'decline' then
    v_status := 'declined';
  else
    select count(distinct sr.responder_id) into v_accepts
    from public.settlement_responses sr
    join public.case_participants cp on cp.case_id = sr.case_id and cp.user_id = sr.responder_id
         and cp.left_at is null
    where sr.proposal_id = p_proposal and sr.decision = 'accept';
    v_status := case when v_accepts >= 2 then 'accepted' else 'pending' end;
  end if;

  if v_status <> 'pending' then
    update public.settlement_proposals set status = v_status, resolved_at = now() where id = p_proposal;
  end if;

  perform public.log_case_event(v_prop.case_id, v_uid,
    'settlement_' || v_status,
    case v_status when 'accepted' then 'Settlement mutually accepted'
                  when 'declined' then public.display_name_of(v_uid) || ' declined the proposal'
                  else public.display_name_of(v_uid) || ' responded to the proposal' end,
    case v_status when 'accepted' then 'Your proposal was accepted'
                  else 'Your proposal received a response' end,
    case v_status when 'accepted' then 'Both of you have explicitly accepted the same proposal.'
                  else 'The proposal was not accepted. You can talk more or propose something different.' end,
    '/cases/' || v_prop.case_id::text || '/settlement');
  return v_status;
end $$;

create or replace function public.withdraw_settlement(p_proposal uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
  v_case uuid;
begin
  select case_id into v_case from public.settlement_proposals
  where id = p_proposal and proposed_by = v_uid and status = 'pending';
  if v_case is null then raise exception 'Proposal not found'; end if;
  update public.settlement_proposals set status = 'withdrawn', resolved_at = now() where id = p_proposal;
  perform public.log_case_event(v_case, v_uid, 'settlement_withdrawn',
    public.display_name_of(v_uid) || ' withdrew their proposal',
    'A proposal was withdrawn', 'You can talk more or propose something different.',
    '/cases/' || v_case::text || '/settlement');
end $$;

-- Leaving ends your access. When no active participant remains the case is deleted.
create or replace function public.leave_case(p_case uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
begin
  if public.my_case_role(p_case) is null then raise exception 'Case not found'; end if;
  update public.invitations set status = 'revoked', responded_at = now()
  where case_id = p_case and status = 'pending';
  perform public.log_case_event(p_case, v_uid, 'participant_left',
    public.display_name_of(v_uid) || ' left the case',
    public.display_name_of(v_uid) || ' has left the case',
    'Leaving is always allowed. The case stays readable to you until you also leave, which deletes it.');
  update public.case_participants set left_at = now(), ready_for_finals = false
  where case_id = p_case and user_id = v_uid;
  return not exists (select 1 from public.cases where id = p_case);
end $$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := public.require_user();
begin
  delete from auth.users where id = v_uid;
end $$;

-- ---------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

alter table public.profiles             enable row level security;
alter table public.cases                enable row level security;
alter table public.case_participants    enable row level security;
alter table public.invitations          enable row level security;
alter table public.statements           enable row level security;
alter table public.replies              enable row level security;
alter table public.evidence             enable row level security;
alter table public.settlement_proposals enable row level security;
alter table public.settlement_responses enable row level security;
alter table public.notifications        enable row level security;
alter table public.case_activity        enable row level security;
alter table public.reports              enable row level security;

-- profiles: yourself, or people you share a case with
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_case_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- cases: only active participants (creation goes through create_case)
create policy cases_select on public.cases for select to authenticated
  using (public.is_case_participant(id));
create policy cases_update on public.cases for update to authenticated
  using (public.my_case_role(id) = 'creator') with check (public.my_case_role(id) = 'creator');

create policy participants_select on public.case_participants for select to authenticated
  using (public.is_case_participant(case_id));

create policy invitations_select on public.invitations for select to authenticated
  using (public.is_case_participant(case_id));

-- statements: participants read submitted statements; drafts are private to the author;
-- a partner's FINAL statement becomes visible only after you have submitted your own
create policy statements_select on public.statements for select to authenticated
  using (public.is_case_participant(case_id)
         and (author_id = (select auth.uid())
              or (status = 'submitted'
                  and (kind <> 'final' or public.has_submitted_final(case_id)))));
create policy statements_insert on public.statements for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_case_participant(case_id));
create policy statements_update on public.statements for update to authenticated
  using (author_id = (select auth.uid()) and status = 'draft' and public.is_case_participant(case_id))
  with check (author_id = (select auth.uid()));
create policy statements_delete on public.statements for delete to authenticated
  using (author_id = (select auth.uid()) and status = 'draft');

create policy replies_select on public.replies for select to authenticated
  using (public.is_case_participant(case_id));
create policy replies_insert on public.replies for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_case_participant(case_id));

create policy evidence_select on public.evidence for select to authenticated
  using (public.is_case_participant(case_id));
create policy evidence_insert on public.evidence for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and public.is_case_participant(case_id));
create policy evidence_update on public.evidence for update to authenticated
  using (uploaded_by = (select auth.uid())) with check (uploaded_by = (select auth.uid()));
create policy evidence_delete on public.evidence for delete to authenticated
  using (uploaded_by = (select auth.uid()));

create policy proposals_select on public.settlement_proposals for select to authenticated
  using (public.is_case_participant(case_id));
create policy responses_select on public.settlement_responses for select to authenticated
  using (public.is_case_participant(case_id));

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

create policy activity_select on public.case_activity for select to authenticated
  using (public.is_case_participant(case_id));

create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid())
              and (case_id is null or public.is_case_participant(case_id)));
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 7. PRIVILEGES — anonymous visitors get nothing; signed-in users get
--    only the columns/operations the app needs (RLS still applies).
-- ---------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, avatar_path) on public.profiles to authenticated;

grant select on public.cases to authenticated;
grant update (title, description, category, incident_period) on public.cases to authenticated;

grant select on public.case_participants to authenticated;

-- invitation code hashes are never readable
grant select (id, case_id, created_by, invitee_email, status, expires_at, accepted_by, created_at, responded_at)
  on public.invitations to authenticated;

grant select, insert, delete on public.statements to authenticated;
grant update (body, sections, status) on public.statements to authenticated;

grant select, insert on public.replies to authenticated;

grant select, insert, delete on public.evidence to authenticated;
grant update (title, note) on public.evidence to authenticated;

grant select on public.settlement_proposals to authenticated;
grant select on public.settlement_responses to authenticated;

grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

grant select on public.case_activity to authenticated;

grant select, insert on public.reports to authenticated;

-- functions callable by signed-in users
grant execute on function public.is_case_participant(uuid) to authenticated;
grant execute on function public.my_case_role(uuid) to authenticated;
grant execute on function public.shares_case_with(uuid) to authenticated;
grant execute on function public.case_is_resolved(uuid) to authenticated;
grant execute on function public.has_submitted_final(uuid) to authenticated;
grant execute on function public.safe_uuid(text) to authenticated;
grant execute on function public.create_case(text, text, text, text, text, boolean) to authenticated;
grant execute on function public.create_invitation(uuid, text, integer) to authenticated;
grant execute on function public.get_invitation(text, uuid) to authenticated;
grant execute on function public.accept_invitation(text, uuid) to authenticated;
grant execute on function public.decline_invitation(text, uuid) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
grant execute on function public.my_pending_invitations() to authenticated;
grant execute on function public.set_ready_for_finals(uuid, boolean) to authenticated;
grant execute on function public.propose_settlement(uuid, text, text) to authenticated;
grant execute on function public.respond_settlement(uuid, text, text) to authenticated;
grant execute on function public.withdraw_settlement(uuid) to authenticated;
grant execute on function public.leave_case(uuid) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
-- helpers invoked from inside triggers / other functions also need execute for the caller role
grant execute on function public.require_user() to authenticated;
grant execute on function public.normalize_invite_code(text) to authenticated;
grant execute on function public.display_name_of(uuid) to authenticated;

-- future objects created in public are not automatically exposed
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 8. STORAGE — private buckets, size and type limits, per-case access
--    Paths: evidence/<case_id>/<user_id>/<random>.<ext>
--           avatars/<user_id>/<random>.<ext>
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('evidence', 'evidence', false, 10485760, array[
     'image/jpeg','image/png','image/webp','image/gif','image/heic','application/pdf','text/plain',
     'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists rc_evidence_select on storage.objects;
drop policy if exists rc_evidence_insert on storage.objects;
drop policy if exists rc_evidence_delete on storage.objects;
drop policy if exists rc_avatars_select on storage.objects;
drop policy if exists rc_avatars_insert on storage.objects;
drop policy if exists rc_avatars_update on storage.objects;
drop policy if exists rc_avatars_delete on storage.objects;

create policy rc_evidence_select on storage.objects for select to authenticated
  using (bucket_id = 'evidence'
         and public.is_case_participant(public.safe_uuid((storage.foldername(name))[1])));
create policy rc_evidence_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence'
              and (storage.foldername(name))[2] = (select auth.uid())::text
              and public.is_case_participant(public.safe_uuid((storage.foldername(name))[1]))
              and not public.case_is_resolved(public.safe_uuid((storage.foldername(name))[1])));
create policy rc_evidence_delete on storage.objects for delete to authenticated
  using (bucket_id = 'evidence' and (storage.foldername(name))[2] = (select auth.uid())::text);

create policy rc_avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars'
         and ((storage.foldername(name))[1] = (select auth.uid())::text
              or public.shares_case_with(public.safe_uuid((storage.foldername(name))[1]))));
create policy rc_avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rc_avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rc_avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
