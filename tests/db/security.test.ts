/**
 * Database security & workflow tests.
 * Runs the real migration against a local PostgreSQL with a minimal Supabase shim
 * (auth.users, auth.uid(), storage.objects) and acts as three different users:
 *   A = case creator, B = invited partner, C = unrelated outsider.
 *
 * Run with:  npm run test:db   (needs PGHOST/PGPORT pointing at a local Postgres)
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')
const DB = `rc_test_${Date.now()}`
const enabled = !!process.env.PGPORT

let admin: pg.Client
let pool: pg.Pool

type Row = Record<string, any>

async function as(uid: string | null, sql: string, params: unknown[] = []): Promise<Row[]> {
  const c = await pool.connect()
  try {
    await c.query('begin')
    if (uid) {
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: uid, role: 'authenticated' }),
      ])
      await c.query('set local role authenticated')
    } else {
      await c.query('set local role anon')
    }
    const r = await c.query(sql, params)
    await c.query('commit')
    return r.rows
  } catch (e) {
    await c.query('rollback')
    throw e
  } finally {
    c.release()
  }
}

async function sys(sql: string, params: unknown[] = []): Promise<Row[]> {
  return (await pool.query(sql, params)).rows
}

async function signUp(email: string, name: string): Promise<string> {
  const [u] = await sys(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, JSON.stringify({ display_name: name })],
  )
  return u.id
}

let A = '', B = '', C = ''
let caseId = '', code = '', initialId = '', responseId = ''

describe.skipIf(!enabled)('Relationship Court database security', () => {
  beforeAll(async () => {
    admin = new pg.Client({ database: 'postgres' })
    await admin.connect()
    await admin.query(`create database ${DB}`)
    pool = new pg.Pool({ database: DB, max: 4 })
    await pool.query(readFileSync(resolve(ROOT, 'tests/db/supabase_shim.sql'), 'utf8'))
    await pool.query(
      readFileSync(resolve(ROOT, 'supabase/migrations/20261210000000_relationship_court.sql'), 'utf8'),
    )
    A = await signUp('arman@example.com', 'Arman')
    B = await signUp('aleyha@example.com', 'Aleyha')
    C = await signUp('outsider@example.com', 'Outsider')
  })

  afterAll(async () => {
    await pool?.end()
    await admin?.query(`drop database if exists ${DB}`)
    await admin?.end()
  })

  // ---------------------------------------------------------------- auth/profile
  it('creates a profile for each new account', async () => {
    const rows = await sys(`select display_name from public.profiles order by display_name`)
    expect(rows.map((r) => r.display_name)).toEqual(['Aleyha', 'Arman', 'Outsider'])
  })

  it('anonymous visitors cannot read any private table or call functions', async () => {
    for (const t of ['profiles', 'cases', 'statements', 'replies', 'evidence', 'notifications',
      'case_activity', 'case_participants', 'invitations', 'settlement_proposals']) {
      await expect(as(null, `select * from public.${t}`)).rejects.toThrow(/permission denied/)
    }
    await expect(as(null, `select public.create_case('x','','trust','','',false)`)).rejects.toThrow(
      /permission denied/,
    )
    await expect(as(null, `select * from public.get_invitation('AAAA-BBBB-CCCC')`)).rejects.toThrow(
      /permission denied/,
    )
  })

  it('a user sees only their own profile before sharing a case', async () => {
    const rows = await as(C, `select id from public.profiles`)
    expect(rows.map((r) => r.id)).toEqual([C])
  })

  it('a user cannot edit someone else\'s profile', async () => {
    await as(C, `update public.profiles set display_name = 'hacked' where id = $1`, [A])
    const [p] = await sys(`select display_name from public.profiles where id = $1`, [A])
    expect(p.display_name).toBe('Arman')
    await expect(as(C, `update public.profiles set id = $1 where id = $2`, [A, C])).rejects.toThrow(
      /permission denied/,
    )
  })

  // ---------------------------------------------------------------- cases
  it('rejects invalid case input', async () => {
    await expect(
      as(A, `select public.create_case('x','','trust','','body text here',false)`),
    ).rejects.toThrow(/check constraint/)
    await expect(
      as(A, `select public.create_case('Valid title','','not_a_category','','body text here',false)`),
    ).rejects.toThrow(/check constraint/)
    await expect(
      as(A, `insert into public.cases (title, category) values ('Direct insert','trust')`),
    ).rejects.toThrow(/permission denied/)
  })

  it('creator creates a case with a draft statement visible only to them', async () => {
    const [r] = await as(
      A,
      `select public.create_case($1,$2,$3,$4,$5,false) as id`,
      ['The missed dinner', 'What happened on Friday', 'time_attention', 'Last Friday', 'Draft text that is long enough'],
    )
    caseId = r.id
    expect(caseId).toBeTruthy()
    expect(await as(A, `select id from public.cases`)).toHaveLength(1)
    expect(await as(B, `select id from public.cases`)).toHaveLength(0)
    expect(await as(C, `select id from public.cases`)).toHaveLength(0)
    const [s] = await as(A, `select id, status from public.statements where case_id = $1`, [caseId])
    initialId = s.id
    expect(s.status).toBe('draft')
  })

  it('cannot invite before the initial statement is submitted', async () => {
    await expect(as(A, `select * from public.create_invitation($1)`, [caseId])).rejects.toThrow(
      /Submit your initial statement/,
    )
  })

  it('rejects submitting a too-short statement, then accepts a proper one', async () => {
    await expect(
      as(A, `update public.statements set body = 'short', status = 'submitted' where id = $1`, [initialId]),
    ).rejects.toThrow(/at least 10 characters/)
    await as(
      A,
      `update public.statements set body = $2, status = 'submitted' where id = $1`,
      [initialId, 'I felt ignored when plans changed without a message.'],
    )
    const [s] = await sys(`select status, submitted_at from public.statements where id = $1`, [initialId])
    expect(s.status).toBe('submitted')
    expect(s.submitted_at).toBeTruthy()
  })

  it('submitted statements cannot be edited or deleted, even by their author', async () => {
    const upd = await as(A, `update public.statements set body = 'rewritten history!!' where id = $1 returning id`, [initialId])
    expect(upd).toHaveLength(0)
    const del = await as(A, `delete from public.statements where id = $1 returning id`, [initialId])
    expect(del).toHaveLength(0)
    const [s] = await sys(`select body from public.statements where id = $1`, [initialId])
    expect(s.body).toMatch(/^I felt ignored/)
  })

  it('outsider cannot invite, write into, or read the case', async () => {
    await expect(as(C, `select * from public.create_invitation($1)`, [caseId])).rejects.toThrow(
      /Only the person who opened/,
    )
    await expect(
      as(C, `insert into public.statements (case_id, author_id, kind, body) values ($1,$2,'rebuttal','sneaky text here')`, [caseId, C]),
    ).rejects.toThrow(/row-level security|not an active participant/)
  })

  // ---------------------------------------------------------------- invitations
  it('creator generates an invitation code; the hash is never readable', async () => {
    const [inv] = await as(A, `select * from public.create_invitation($1, null, 7)`, [caseId])
    code = inv.code
    expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/)
    await expect(as(A, `select code_hash from public.invitations`)).rejects.toThrow(/permission denied/)
    const [stored] = await sys(`select code_hash from public.invitations where case_id = $1`, [caseId])
    expect(stored.code_hash).not.toContain(code.replaceAll('-', ''))
  })

  it('a wrong code reveals nothing', async () => {
    await expect(as(C, `select * from public.get_invitation('ZZZZ-ZZZZ-ZZZZ')`)).rejects.toThrow(
      /Invitation not found/,
    )
  })

  it('the invited partner can preview (no statement content) and accept; creator is notified', async () => {
    const [preview] = await as(B, `select * from public.get_invitation($1)`, [code.toLowerCase()])
    expect(preview.inviter_name).toBe('Arman')
    expect(preview.case_title).toBe('The missed dinner')
    expect(preview.status).toBe('pending')
    expect(Object.keys(preview)).not.toContain('body')

    const [acc] = await as(B, `select public.accept_invitation($1) as case_id`, [code])
    expect(acc.case_id).toBe(caseId)
    const notes = await as(A, `select title from public.notifications`)
    expect(notes.map((n) => n.title)).toContain('Aleyha accepted your invitation')
    expect(await as(B, `select id from public.cases`)).toHaveLength(1)
  })

  it('a used code cannot be reused by anyone else', async () => {
    await expect(as(C, `select public.accept_invitation($1)`, [code])).rejects.toThrow(/no longer active/)
  })

  it('case details are frozen after the partner joins', async () => {
    await expect(
      as(A, `update public.cases set title = 'A different story' where id = $1`, [caseId]),
    ).rejects.toThrow(/cannot be changed after your partner has joined/)
  })

  it('participants can now see each other\'s names, outsider still cannot', async () => {
    const forB = await as(B, `select display_name from public.profiles order by display_name`)
    expect(forB.map((r) => r.display_name)).toEqual(['Aleyha', 'Arman'])
    const forC = await as(C, `select display_name from public.profiles`)
    expect(forC.map((r) => r.display_name)).toEqual(['Outsider'])
  })

  // ---------------------------------------------------------------- response & discussion
  it('partner response draft is private until submitted, then creator is notified', async () => {
    const [r] = await as(
      B,
      `insert into public.statements (case_id, author_id, kind, body, sections)
       values ($1,$2,'response','My side of it, still drafting.', $3) returning id`,
      [caseId, B, JSON.stringify({ perspective: 'I was stuck at work', hurt: 'Feeling blamed' })],
    )
    responseId = r.id
    expect(await as(A, `select id from public.statements where id = $1`, [responseId])).toHaveLength(0)
    await as(B, `update public.statements set status = 'submitted' where id = $1`, [responseId])
    expect(await as(A, `select id from public.statements where id = $1`, [responseId])).toHaveLength(1)
    const notes = await as(A, `select title from public.notifications`)
    expect(notes.map((n) => n.title)).toContain('Aleyha submitted their response')
  })

  it('rejects unknown statement sections', async () => {
    await expect(
      as(A, `insert into public.statements (case_id, author_id, kind, body, sections) values ($1,$2,'rebuttal','A further thought here', '{"evil":"x"}')`, [caseId, A]),
    ).rejects.toThrow(/Unknown statement section/)
  })

  it('nobody can edit the other person\'s statement', async () => {
    const r = await as(A, `update public.statements set body = 'edited by A!!!!' where id = $1 returning id`, [responseId])
    expect(r).toHaveLength(0)
    await expect(
      as(A, `insert into public.statements (case_id, author_id, kind, body, status) values ($1,$2,'response','pretending to be B here','submitted')`, [caseId, B]),
    ).rejects.toThrow(/row-level security|own statements/)
  })

  it('replies work, notify the other person, and cannot be edited afterwards', async () => {
    const [rep] = await as(
      A,
      `insert into public.replies (case_id, statement_id, author_id, kind, body) values ($1,$2,$3,'question','Why did you not call?') returning id`,
      [caseId, responseId, A],
    )
    const notes = await as(B, `select title from public.notifications`)
    expect(notes.map((n) => n.title)).toContain('Arman asked a question')
    await expect(as(A, `update public.replies set body = 'changed' where id = $1`, [rep.id])).rejects.toThrow(
      /permission denied/,
    )
    await expect(
      as(B, `insert into public.replies (case_id, statement_id, author_id, body) values ($1,$2,$3,'fake')`, [caseId, responseId, A]),
    ).rejects.toThrow(/row-level security|own replies/)
    await expect(
      as(C, `insert into public.replies (case_id, statement_id, author_id, body) values ($1,$2,$3,'hi')`, [caseId, responseId, C]),
    ).rejects.toThrow(/row-level security|submitted statement in this case/)
    expect(await sys(`select count(*)::int as n from public.replies where author_id = $1`, [C])).toEqual([{ n: 0 }])
  })

  it('outsider cannot read anything in the case', async () => {
    for (const t of ['cases', 'statements', 'replies', 'evidence', 'case_activity', 'case_participants',
      'settlement_proposals', 'settlement_responses']) {
      expect(await as(C, `select * from public.${t}`)).toHaveLength(0)
    }
    const invCols = 'id, case_id, status'
    expect(await as(C, `select ${invCols} from public.invitations`)).toHaveLength(0)
    expect(await as(C, `select * from public.notifications where user_id <> $1`, [C])).toHaveLength(0)
  })

  it('clients cannot forge notifications or activity', async () => {
    await expect(
      as(C, `insert into public.notifications (user_id, type, title) values ($1,'x','spoof')`, [A]),
    ).rejects.toThrow(/permission denied/)
    await expect(
      as(A, `insert into public.case_activity (case_id, event_type, summary) values ($1,'x','fake')`, [caseId]),
    ).rejects.toThrow(/permission denied/)
    await expect(as(A, `select public.log_case_event($1, $2, 'x', 'fake')`, [caseId, A])).rejects.toThrow(
      /permission denied/,
    )
  })

  // ---------------------------------------------------------------- evidence & storage
  it('evidence files: private to participants, uploader-only folders and deletion', async () => {
    const bPath = `${caseId}/${B}/photo.png`
    await as(B, `insert into storage.objects (bucket_id, name, owner) values ('evidence',$1,$2)`, [bPath, B])
    await expect(
      as(B, `insert into storage.objects (bucket_id, name) values ('evidence',$1)`, [`${caseId}/${A}/forged.png`]),
    ).rejects.toThrow(/row-level security/)
    await expect(
      as(C, `insert into storage.objects (bucket_id, name) values ('evidence',$1)`, [`${caseId}/${C}/x.png`]),
    ).rejects.toThrow(/row-level security/)
    await expect(
      as(C, `insert into storage.objects (bucket_id, name) values ('evidence','not-a-uuid/${C}/x.png')`),
    ).rejects.toThrow(/row-level security/)

    expect(await as(A, `select name from storage.objects where bucket_id='evidence'`)).toHaveLength(1)
    expect(await as(C, `select name from storage.objects where bucket_id='evidence'`)).toHaveLength(0)
    expect(await as(A, `delete from storage.objects where name = $1 returning id`, [bPath])).toHaveLength(0)

    await as(
      B,
      `insert into public.evidence (case_id, uploaded_by, kind, title, note, storage_path, file_name, mime_type, size_bytes)
       values ($1,$2,'file','Screenshot of plan','Shared with consent',$3,'photo.png','image/png',2048)`,
      [caseId, B, bPath],
    )
    await expect(
      as(B, `insert into public.evidence (case_id, uploaded_by, kind, title, storage_path, file_name, mime_type, size_bytes)
             values ($1,$2,'file','bad',$3,'run.exe','application/pdf',10)`, [caseId, B, `${caseId}/${B}/run.exe`]),
    ).rejects.toThrow(/check constraint/)
    await expect(
      as(B, `insert into public.evidence (case_id, uploaded_by, kind, title, storage_path, file_name, mime_type, size_bytes)
             values ($1,$2,'file','big',$3,'big.pdf','application/pdf',20000000)`, [caseId, B, `${caseId}/${B}/big.pdf`]),
    ).rejects.toThrow(/check constraint/)
    await expect(
      as(B, `insert into public.evidence (case_id, uploaded_by, kind, title, storage_path, file_name, mime_type, size_bytes)
             values ($1,$2,'file','elsewhere',$3,'a.pdf','application/pdf',10)`, [caseId, B, `${caseId}/${A}/a.pdf`]),
    ).rejects.toThrow(/Invalid evidence file location/)

    await as(A, `insert into public.evidence (case_id, uploaded_by, kind, title, note) values ($1,$2,'note','Calendar note','We had booked 8pm')`, [caseId, A])
    expect(await as(A, `select id from public.evidence`)).toHaveLength(2)
    expect(await as(A, `delete from public.evidence where uploaded_by = $1 returning id`, [B])).toHaveLength(0)
    expect(await as(C, `select id from public.evidence`)).toHaveLength(0)
  })

  it('avatars are visible only to yourself and people you share a case with', async () => {
    await as(A, `insert into storage.objects (bucket_id, name) values ('avatars',$1)`, [`${A}/me.png`])
    await expect(
      as(C, `insert into storage.objects (bucket_id, name) values ('avatars',$1)`, [`${A}/evil.png`]),
    ).rejects.toThrow(/row-level security/)
    expect(await as(B, `select name from storage.objects where bucket_id='avatars'`)).toHaveLength(1)
    expect(await as(C, `select name from storage.objects where bucket_id='avatars'`)).toHaveLength(0)
  })

  // ---------------------------------------------------------------- finals & settlement
  it('final statements and settlement are locked until their stage', async () => {
    await expect(
      as(A, `insert into public.statements (case_id, author_id, kind, sections) values ($1,$2,'final','{"need":"time"}')`, [caseId, A]),
    ).rejects.toThrow(/Final statements open/)
    await expect(as(A, `select public.propose_settlement($1,'reconciliation','')`, [caseId])).rejects.toThrow(
      /after both final statements/,
    )
  })

  it('both mark discussion complete, then each submits a final statement independently', async () => {
    await as(A, `select public.set_ready_for_finals($1, true)`, [caseId])
    await expect(
      as(A, `insert into public.statements (case_id, author_id, kind, sections) values ($1,$2,'final','{"need":"time"}')`, [caseId, A]),
    ).rejects.toThrow(/Final statements open/)
    await as(B, `select public.set_ready_for_finals($1, true)`, [caseId])
    const acts = await as(A, `select event_type from public.case_activity where case_id = $1`, [caseId])
    expect(acts.map((a) => a.event_type)).toContain('discussion_completed')

    await expect(
      as(A, `insert into public.statements (case_id, author_id, kind, status, sections) values ($1,$2,'final','submitted','{"need":"  "}')`, [caseId, A]),
    ).rejects.toThrow(/at least one section/)
    await as(A, `insert into public.statements (case_id, author_id, kind, status, sections) values ($1,$2,'final','submitted',$3)`, [
      caseId, A, JSON.stringify({ understand: 'I value our time', responsibility: 'I overreacted', change: 'Text early', need: 'Updates', willing: 'Listen first' }),
    ])
    await as(B, `insert into public.statements (case_id, author_id, kind, status, sections) values ($1,$2,'final','draft',$3)`, [
      caseId, B, JSON.stringify({ understand: 'Work was chaotic' }),
    ])
    // B's draft final is invisible to A, and A's submitted final stays hidden from B until B submits
    expect(await as(A, `select id from public.statements where kind='final'`)).toHaveLength(1)
    const bSees = await as(B, `select author_id from public.statements where kind='final'`)
    expect(bSees.map((r) => r.author_id)).toEqual([B])
    await expect(as(A, `select public.propose_settlement($1,'reconciliation','')`, [caseId])).rejects.toThrow(
      /after both final statements/,
    )
    await as(B, `update public.statements set status='submitted' where case_id=$1 and author_id=$2 and kind='final'`, [caseId, B])
    expect(await as(A, `select id from public.statements where kind='final'`)).toHaveLength(2)
    expect(await as(B, `select id from public.statements where kind='final'`)).toHaveLength(2)
    // a second final by the same person is impossible
    await expect(
      as(A, `insert into public.statements (case_id, author_id, kind, status, sections) values ($1,$2,'final','submitted','{"need":"more"}')`, [caseId, A]),
    ).rejects.toThrow(/duplicate key/)
  })

  it('settlement: decline keeps it unaccepted; only explicit acceptance by both settles', async () => {
    const [p1] = await as(A, `select public.propose_settlement($1,'reconciliation','Weekly check-ins') as id`, [caseId])
    await expect(as(A, `select public.respond_settlement($1,'accept')`, [p1.id])).rejects.toThrow(/withdraw it instead/)
    await expect(as(C, `select public.respond_settlement($1,'accept')`, [p1.id])).rejects.toThrow(/Proposal not found/)
    await expect(as(A, `select public.propose_settlement($1,'closure','')`, [caseId])).rejects.toThrow(/already a proposal/)

    const [d] = await as(B, `select public.respond_settlement($1,'decline','Not yet') as s`, [p1.id])
    expect(d.s).toBe('declined')
    const [s1] = await sys(`select status from public.settlement_proposals where id=$1`, [p1.id])
    expect(s1.status).toBe('declined')

    const [p2] = await as(B, `select public.propose_settlement($1,'take_time','Two weeks of space') as id`, [caseId])
    const [w] = await as(A, `select public.respond_settlement($1,'accept','Agreed') as s`, [p2.id])
    expect(w.s).toBe('accepted')
    // take_time accepted keeps the case open; a reconciliation can still be proposed later
    const [p3] = await as(A, `select public.propose_settlement($1,'reconciliation','') as id`, [caseId])
    const [w3] = await as(B, `select public.respond_settlement($1,'accept','') as s`, [p3.id])
    expect(w3.s).toBe('accepted')
    const notes = await as(A, `select title from public.notifications`)
    expect(notes.map((n) => n.title)).toContain('Your proposal was accepted')
  })

  it('a settled case becomes read-only', async () => {
    await expect(
      as(A, `insert into public.statements (case_id, author_id, kind, body) values ($1,$2,'rebuttal','one more thing to say')`, [caseId, A]),
    ).rejects.toThrow(/settled/)
    await expect(as(A, `select public.propose_settlement($1,'closure','')`, [caseId])).rejects.toThrow(/already settled/)
  })

  // ---------------------------------------------------------------- notifications & reports
  it('notifications: own only, can mark read, cannot rewrite content', async () => {
    const r = await as(A, `update public.notifications set read_at = now() where user_id = $1 returning id`, [A])
    expect(r.length).toBeGreaterThan(0)
    expect(await as(C, `update public.notifications set read_at = now() where user_id = $1 returning id`, [A])).toHaveLength(0)
    await expect(as(A, `update public.notifications set title = 'x'`)).rejects.toThrow(/permission denied/)
  })

  it('participants can report content; outsiders cannot report into a case', async () => {
    await as(B, `insert into public.reports (case_id, reporter_id, target_type, target_id, reason, details) values ($1,$2,'reply',null,'harassment','test')`, [caseId, B])
    await expect(
      as(C, `insert into public.reports (case_id, reporter_id, target_type, reason) values ($1,$2,'case','other')`, [caseId, C]),
    ).rejects.toThrow(/row-level security/)
    expect(await as(A, `select id from public.reports`)).toHaveLength(0)
  })

  // ---------------------------------------------------------------- invitation edge cases
  it('expired and revoked invitations cannot be used; email invitations are bound to that email', async () => {
    const [cid] = await as(C, `select public.create_case('Second case','','trust','','A long enough statement',true) as id`)
    const [inv1] = await as(C, `select * from public.create_invitation($1, null, 1)`, [cid.id])
    await sys(`update public.invitations set expires_at = now() - interval '1 minute' where id = $1`, [inv1.invitation_id])
    const [prev] = await as(A, `select status from public.get_invitation($1)`, [inv1.code])
    expect(prev.status).toBe('expired')
    await expect(as(A, `select public.accept_invitation($1)`, [inv1.code])).rejects.toThrow(/expired/)

    const [inv2] = await as(C, `select * from public.create_invitation($1, null, 7)`, [cid.id])
    await as(C, `select public.revoke_invitation($1)`, [inv2.invitation_id])
    await expect(as(A, `select public.accept_invitation($1)`, [inv2.code])).rejects.toThrow(/no longer active/)

    const [inv3] = await as(C, `select * from public.create_invitation($1, 'Aleyha@Example.com', 7)`, [cid.id])
    const pending = await as(B, `select * from public.my_pending_invitations()`)
    expect(pending.map((p) => p.case_title)).toContain('Second case')
    expect(await as(A, `select * from public.my_pending_invitations()`)).toHaveLength(0)
    await expect(as(A, `select public.accept_invitation($1)`, [inv3.code])).rejects.toThrow(/different email/)
    await expect(as(A, `select public.accept_invitation(null, $1)`, [inv3.invitation_id])).rejects.toThrow(/not found/)
    await as(B, `select public.decline_invitation(null, $1)`, [inv3.invitation_id])
    const cn = await as(C, `select title from public.notifications`)
    expect(cn.map((n) => n.title)).toContain('Your invitation was declined')
    expect(await as(B, `select id from public.cases where id = $1`, [cid.id])).toHaveLength(0)
  })

  it('invitation for an email that registers later shows up after sign-up', async () => {
    const [cid] = await as(A, `select public.create_case('Third case','','other','','A long enough statement',true) as id`)
    await as(A, `select * from public.create_invitation($1, 'later@example.com', 7)`, [cid.id])
    const D = await signUp('later@example.com', 'Later')
    const n = await as(D, `select title, link from public.notifications`)
    expect(n[0].title).toBe('You have a case invitation')
    expect(await as(D, `select * from public.my_pending_invitations()`)).toHaveLength(1)
  })

  // ---------------------------------------------------------------- leaving & deletion
  it('leaving ends access; when both leave the case and its contents are deleted', async () => {
    const before = await sys(`select count(*)::int as n from public.statements where case_id=$1`, [caseId])
    expect(before[0].n).toBeGreaterThan(0)
    const [l1] = await as(B, `select public.leave_case($1) as deleted`, [caseId])
    expect(l1.deleted).toBe(false)
    expect(await as(B, `select id from public.cases where id=$1`, [caseId])).toHaveLength(0)
    expect(await as(B, `select id from public.statements where case_id=$1`, [caseId])).toHaveLength(0)
    expect(await as(B, `select name from storage.objects where bucket_id='evidence'`)).toHaveLength(0)
    const an = await as(A, `select title from public.notifications`)
    expect(an.map((n) => n.title)).toContain('Aleyha has left the case')
    // A can still read B's past statements
    expect(await as(A, `select id from public.statements where author_id=$1`, [B])).not.toHaveLength(0)

    const [l2] = await as(A, `select public.leave_case($1) as deleted`, [caseId])
    expect(l2.deleted).toBe(true)
    const left = await sys(`select
      (select count(*) from public.cases where id=$1)::int as c,
      (select count(*) from public.statements where case_id=$1)::int as s,
      (select count(*) from public.replies where case_id=$1)::int as r,
      (select count(*) from public.evidence where case_id=$1)::int as e`, [caseId])
    expect(left[0]).toEqual({ c: 0, s: 0, r: 0, e: 0 })
  })

  it('deleting an account removes the user and their content; the partner keeps the case', async () => {
    const E = await signUp('e@example.com', 'Eve')
    const F = await signUp('f@example.com', 'Faris')
    const [cid] = await as(E, `select public.create_case('Shared case','','trust','','Statement by Eve here',true) as id`)
    const [inv] = await as(E, `select * from public.create_invitation($1)`, [cid.id])
    await as(F, `select public.accept_invitation($1)`, [inv.code])
    await as(F, `insert into public.statements (case_id, author_id, kind, body, status) values ($1,$2,'response','Faris response text','submitted')`, [cid.id, F])
    const [solo] = await as(F, `select public.create_case('Solo draft','','other','','',false) as id`)

    await as(F, `select public.delete_my_account()`)
    expect(await sys(`select id from auth.users where id=$1`, [F])).toHaveLength(0)
    expect(await sys(`select id from public.profiles where id=$1`, [F])).toHaveLength(0)
    expect(await sys(`select id from public.cases where id=$1`, [solo.id])).toHaveLength(0)
    expect(await as(E, `select id from public.cases where id=$1`, [cid.id])).toHaveLength(1)
    expect(await as(E, `select id from public.statements where author_id=$1`, [F])).toHaveLength(0)
    const en = await as(E, `select title from public.notifications`)
    expect(en.map((n) => n.title)).toContain('A participant has left')
  })
})
