-- =====================================================================
-- OPTIONAL DEMO DATA — clearly separated from real data.
--
-- Creates ONE example case titled "[DEMO] The weekend plans" between two
-- accounts that ALREADY EXIST (register both in the app first).
-- Replace the two email addresses below, then run in Supabase → SQL Editor.
-- To remove it later, both people simply "Leave case" in the app (which deletes it),
-- or run:  delete from public.cases where title like '[DEMO]%';
-- =====================================================================
do $$
declare
  v_a uuid;
  v_b uuid;
  v_case uuid;
  v_code text;
  v_resp uuid;
begin
  select id into v_a from auth.users where lower(email) = lower('PARTNER_A_EMAIL@example.com');
  select id into v_b from auth.users where lower(email) = lower('PARTNER_B_EMAIL@example.com');
  if v_a is null or v_b is null then
    raise exception 'Register both accounts in the app first, then put their emails in this script.';
  end if;

  -- Partner A opens the case and invites
  perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
  v_case := public.create_case(
    '[DEMO] The weekend plans',
    'Example case to explore the app. Safe to delete.',
    'time_attention', 'Example — last Saturday',
    'When our Saturday plans changed at the last minute, I felt like I was not a priority. I would like us to understand what happened and how to avoid it next time.',
    true);
  select code into v_code from public.create_invitation(v_case, null, 7);

  -- Alex accepts and responds
  perform set_config('request.jwt.claims', json_build_object('sub', v_b, 'role', 'authenticated')::text, true);
  perform public.accept_invitation(v_code);
  insert into public.statements (case_id, author_id, kind, body, sections, status)
  values (v_case, v_b, 'response',
    'Thank you for writing this down. I understand why it felt that way, and I want to explain my side.',
    jsonb_build_object(
      'perspective', 'A meeting ran late and I could not step out.',
      'hurt', 'It hurt to feel that it looked deliberate.',
      'wish_understood', 'Our plans matter to me too.'),
    'submitted')
  returning id into v_resp;

  -- Partner A asks a question
  perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
  insert into public.replies (case_id, statement_id, author_id, kind, body)
  values (v_case, v_resp, v_a, 'question', 'Could you have sent a quick message when it started running late?');

  raise notice 'Demo case created: %', v_case;
end $$;
