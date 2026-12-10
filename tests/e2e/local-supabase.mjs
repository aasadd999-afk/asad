/**
 * LOCAL TEST BACKEND — used only for automated end-to-end tests.
 *
 * A small HTTP server that speaks the subset of the Supabase API (Auth, PostgREST, Storage)
 * that Relationship Court uses, backed by a real local PostgreSQL database with the REAL
 * migration applied. Every data request runs as the signed-in user with
 * `role authenticated` + JWT claims, so Row Level Security and storage policies are enforced
 * by PostgreSQL exactly as written. Only Supabase's hosting layer is simulated.
 *
 * Usage: node tests/e2e/local-supabase.mjs   (needs PGHOST/PGPORT/PGUSER for a local Postgres)
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PORT = Number(process.env.MOCK_PORT || 54321)
const DB = process.env.MOCK_DB || 'rc_e2e'
const SECRET = crypto.randomBytes(32)
const FILES = path.join(ROOT, 'test-results', 'storage')

// ------------------------------------------------------------------ database setup
const admin = new pg.Client({ database: 'postgres' })
await admin.connect()
await admin.query(`drop database if exists ${DB} with (force)`)
await admin.query(`create database ${DB}`)
await admin.end()
const pool = new pg.Pool({ database: DB, max: 10 })
await pool.query(fs.readFileSync(path.join(ROOT, 'tests/db/supabase_shim.sql'), 'utf8'))
await pool.query(fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261210000000_relationship_court.sql'), 'utf8'))
await pool.query(`create schema auth_mock; create table auth_mock.creds (user_id uuid primary key references auth.users on delete cascade, hash text not null);`)
fs.rmSync(FILES, { recursive: true, force: true })
fs.mkdirSync(FILES, { recursive: true })

const fkRows = (await pool.query(`
  select cl.relname as child, att.attname as col, pcl.relname as parent, patt.attname as pcol
  from pg_constraint c
  join pg_class cl on cl.oid = c.conrelid join pg_namespace n on n.oid = cl.relnamespace
  join pg_class pcl on pcl.oid = c.confrelid
  join pg_attribute att on att.attrelid = c.conrelid and att.attnum = c.conkey[1]
  join pg_attribute patt on patt.attrelid = c.confrelid and patt.attnum = c.confkey[1]
  where c.contype = 'f' and n.nspname = 'public' and array_length(c.conkey, 1) = 1`)).rows

const fnRows = (await pool.query(`
  select p.proname, p.proretset, format_type(p.prorettype, null) as rettype
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`)).rows
const FUNCS = Object.fromEntries(fnRows.map((r) => [r.proname, r]))

// ------------------------------------------------------------------ helpers
const b64url = (b) => Buffer.from(b).toString('base64url')
function signJwt(payload) {
  const h = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const p = b64url(JSON.stringify(payload))
  const s = crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')
  return `${h}.${p}.${s}`
}
function verifyJwt(token) {
  try {
    const [h, p, s] = token.split('.')
    const exp = crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')
    if (!crypto.timingSafeEqual(Buffer.from(s), Buffer.from(exp))) return null
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString())
    if (payload.exp < Date.now() / 1000) return null
    return payload
  } catch { return null }
}
const hashPw = (pw, salt = crypto.randomBytes(16).toString('hex')) =>
  `${salt}:${crypto.scryptSync(pw, salt, 32).toString('hex')}`
const checkPw = (pw, stored) => { const [salt] = stored.split(':'); return hashPw(pw, salt) === stored }

const refreshTokens = new Map()
function userJson(u) {
  return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, user_metadata: u.raw_user_meta_data ?? {},
    app_metadata: { provider: 'email' }, created_at: u.created_at, email_confirmed_at: u.created_at, identities: [] }
}
function session(u) {
  const now = Math.floor(Date.now() / 1000)
  const access = signJwt({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600 })
  const refresh = crypto.randomBytes(24).toString('hex')
  refreshTokens.set(refresh, u.id)
  return { access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: refresh, user: userJson(u) }
}

function send(res, status, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body)
  res.writeHead(status, { 'Content-Type': isBuf ? headers['Content-Type'] ?? 'application/octet-stream' : 'application/json', ...headers })
  res.end(body === undefined ? '' : isBuf ? body : JSON.stringify(body))
}
const authErr = (res, status, msg, code = 'bad_request') => send(res, status, { code: status, error_code: code, msg, error: code, error_description: msg })
const pgErr = (res, e) => send(res, e.code === '42501' ? 403 : 400, { code: e.code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null })

async function readBody(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  return Buffer.concat(chunks)
}

async function asUser(claims, fn) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    if (claims) {
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
      await c.query('set local role authenticated')
    } else {
      await c.query('set local role anon')
    }
    const out = await fn(c)
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}

// ------------------------------------------------------------------ PostgREST subset
const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw Object.assign(new Error(`bad identifier ${s}`), { code: 'PGRST100' })
  return `"${s}"`
}

function splitTop(s) {
  const out = []; let depth = 0; let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

let aliasN = 0
function buildSelect(table, alias, sel) {
  const parts = []
  for (const item of splitTop(sel.replace(/\s+/g, ''))) {
    const m = item.match(/^(?:([a-z_]+):)?([a-z_]+)(?:!([a-z_]+))?\((.*)\)$/i)
    if (item === '*') { parts.push(`${alias}.*`); continue }
    if (!m) {
      const [name, col] = item.includes(':') ? item.split(':') : [item, item]
      parts.push(`${alias}.${ident(col)} as ${ident(name)}`)
      continue
    }
    const [, as, rel, , inner] = m
    const a2 = `t${++aliasN}`
    const toMany = fkRows.find((f) => f.child === rel && f.parent === table)
    const toOne = fkRows.find((f) => f.child === table && f.parent === rel)
    if (toMany) {
      parts.push(`coalesce((select json_agg(x) from (select ${buildSelect(rel, a2, inner)} from public.${ident(rel)} ${a2}
        where ${a2}.${ident(toMany.col)} = ${alias}.${ident(toMany.pcol)}) x), '[]'::json) as ${ident(as || rel)}`)
    } else if (toOne) {
      parts.push(`(select row_to_json(x) from (select ${buildSelect(rel, a2, inner)} from public.${ident(rel)} ${a2}
        where ${a2}.${ident(toOne.pcol)} = ${alias}.${ident(toOne.col)}) x) as ${ident(as || rel)}`)
    } else {
      throw Object.assign(new Error(`Could not find a relationship between '${table}' and '${rel}'`), { code: 'PGRST200' })
    }
  }
  return parts.join(', ')
}

function buildWhere(params, alias, values) {
  const conds = []
  for (const [key, raw] of params) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(key)) continue
    let v = raw; let neg = false
    if (v.startsWith('not.')) { neg = true; v = v.slice(4) }
    const dot = v.indexOf('.')
    const op = v.slice(0, dot); const val = v.slice(dot + 1)
    const col = `${alias}.${ident(key)}`
    let c
    if (op === 'eq') { values.push(val); c = `${col} = $${values.length}` }
    else if (op === 'neq') { values.push(val); c = `${col} <> $${values.length}` }
    else if (op === 'is') c = `${col} is ${val === 'null' ? 'null' : val === 'true' ? 'true' : 'false'}`
    else if (op === 'in') { values.push(val.replace(/^\(|\)$/g, '').split(',')); c = `${col}::text = any($${values.length})` }
    else throw Object.assign(new Error(`unsupported operator ${op}`), { code: 'PGRST100' })
    conds.push(neg ? `not (${c})` : c)
  }
  return conds.length ? `where ${conds.join(' and ')}` : ''
}

async function handleRest(req, res, url, claims) {
  const rest = url.pathname.replace(/^\/rest\/v1\//, '')
  const params = [...url.searchParams.entries()]
  const prefer = req.headers.prefer ?? ''
  const wantsObject = (req.headers.accept ?? '').includes('vnd.pgrst.object')

  if (rest.startsWith('rpc/')) {
    const fn = rest.slice(4)
    const meta = FUNCS[fn]
    if (!meta) return send(res, 404, { code: 'PGRST202', message: `Could not find the function public.${fn}` })
    const args = JSON.parse((await readBody(req)).toString() || '{}')
    const values = []; const named = []
    for (const [k, v] of Object.entries(args)) {
      values.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v)
      named.push(`${ident(k)} => $${values.length}`)
    }
    const call = `public.${ident(fn)}(${named.join(', ')})`
    try {
      const out = await asUser(claims, async (c) => {
        if (meta.proretset) return (await c.query(`select coalesce(json_agg(r), '[]'::json) as v from ${call} r`, values)).rows[0].v
        const r = (await c.query(`select ${call} as v`, values)).rows[0].v
        return meta.rettype === 'void' ? null : r
      })
      return send(res, 200, out)
    } catch (e) { return pgErr(res, e) }
  }

  const table = rest
  ident(table)
  const values = []
  try {
    if (req.method === 'GET') {
      const sel = url.searchParams.get('select') ?? '*'
      const where = buildWhere(params, 'a0', values)
      let order = ''
      const ord = url.searchParams.get('order')
      if (ord) order = 'order by ' + ord.split(',').map((o) => { const [c, d] = o.split('.'); return `a0.${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}` }).join(', ')
      const limit = url.searchParams.get('limit') ? `limit ${Number(url.searchParams.get('limit'))}` : ''
      const sql = `select coalesce(json_agg(t), '[]'::json) as v from (select ${buildSelect(table, 'a0', sel)} from public.${ident(table)} a0 ${where} ${order} ${limit}) t`
      const rows = await asUser(claims, async (c) => (await c.query(sql, values)).rows[0].v)
      if (wantsObject) {
        if (rows.length !== 1) return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })
        return send(res, 200, rows[0])
      }
      return send(res, 200, rows)
    }

    const ret = prefer.includes('return=representation')
    if (req.method === 'POST') {
      const body = JSON.parse((await readBody(req)).toString())
      const list = Array.isArray(body) ? body : [body]
      const out = await asUser(claims, async (c) => {
        const rows = []
        for (const row of list) {
          const cols = Object.keys(row)
          const vals = cols.map((k) => (row[k] !== null && typeof row[k] === 'object' ? JSON.stringify(row[k]) : row[k]))
          const r = await c.query(`insert into public.${ident(table)} (${cols.map(ident).join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')}) ${ret ? 'returning *' : ''}`, vals)
          rows.push(...r.rows)
        }
        return rows
      })
      return ret ? send(res, 201, out) : send(res, 201, undefined)
    }
    if (req.method === 'PATCH') {
      const body = JSON.parse((await readBody(req)).toString())
      const cols = Object.keys(body)
      for (const k of cols) values.push(body[k] !== null && typeof body[k] === 'object' ? JSON.stringify(body[k]) : body[k])
      const sets = cols.map((k, i) => `${ident(k)} = $${i + 1}`).join(', ')
      const where = buildWhere(params, 'a0', values)
      const out = await asUser(claims, async (c) => (await c.query(`update public.${ident(table)} a0 set ${sets} ${where} ${ret ? 'returning a0.*' : ''}`, values)).rows)
      return ret ? send(res, 200, out) : send(res, 204, undefined)
    }
    if (req.method === 'DELETE') {
      const where = buildWhere(params, 'a0', values)
      const out = await asUser(claims, async (c) => (await c.query(`delete from public.${ident(table)} a0 ${where} ${ret ? 'returning a0.*' : ''}`, values)).rows)
      return ret ? send(res, 200, out) : send(res, 204, undefined)
    }
    return send(res, 405, { message: 'method not allowed' })
  } catch (e) { return pgErr(res, e) }
}

// ------------------------------------------------------------------ Storage subset
function parseMultipart(buf, contentType) {
  const boundary = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i)
  if (!boundary) return null
  const sep = Buffer.from(`--${boundary[1] || boundary[2]}`)
  let idx = buf.indexOf(sep)
  while (idx !== -1) {
    const next = buf.indexOf(sep, idx + sep.length)
    if (next === -1) break
    const part = buf.subarray(idx + sep.length + 2, next - 2)
    const headEnd = part.indexOf('\r\n\r\n')
    const head = part.subarray(0, headEnd).toString()
    if (/filename=/i.test(head) || /name=""/.test(head)) {
      const type = head.match(/content-type:\s*([^\r\n]+)/i)?.[1]?.trim()
      return { data: part.subarray(headEnd + 4), type }
    }
    idx = next
  }
  return null
}

const signTok = (bucket, name, exp) => crypto.createHmac('sha256', SECRET).update(`${bucket}/${name}/${exp}`).digest('hex')

async function handleStorage(req, res, url, claims) {
  const p = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\//, ''))
  try {
    let m
    if (req.method === 'GET' && (m = p.match(/^object\/sign\/([^/]+)\/(.+)$/))) {
      const [, bucket, name] = m
      const [exp, tok] = (url.searchParams.get('token') ?? '').split('.')
      if (!tok || Number(exp) < Date.now() / 1000 || tok !== signTok(bucket, name, exp)) return send(res, 400, { error: 'InvalidSignature', message: 'invalid signature' })
      const file = path.join(FILES, bucket, name)
      if (!fs.existsSync(file)) return send(res, 404, { message: 'not found' })
      const meta = JSON.parse(fs.readFileSync(file + '.meta.json', 'utf8'))
      return send(res, 200, fs.readFileSync(file), { 'Content-Type': meta.type })
    }
    if (req.method === 'POST' && (m = p.match(/^object\/sign\/([^/]+)\/(.+)$/))) {
      const [, bucket, name] = m
      const { expiresIn = 60 } = JSON.parse((await readBody(req)).toString() || '{}')
      const visible = await asUser(claims, async (c) => (await c.query(`select 1 from storage.objects where bucket_id = $1 and name = $2`, [bucket, name])).rowCount)
      if (!visible) return send(res, 400, { statusCode: '404', error: 'not_found', message: 'Object not found' })
      const exp = Math.floor(Date.now() / 1000) + Number(expiresIn)
      return send(res, 200, { signedURL: `/object/sign/${bucket}/${name}?token=${exp}.${signTok(bucket, name, exp)}` })
    }
    if (req.method === 'POST' && (m = p.match(/^object\/([^/]+)\/(.+)$/))) {
      const [, bucket, name] = m
      const raw = await readBody(req)
      const ct = req.headers['content-type'] ?? ''
      const part = ct.startsWith('multipart/') ? parseMultipart(raw, ct) : { data: raw, type: ct }
      if (!part) return send(res, 400, { message: 'no file' })
      const b = (await pool.query(`select * from storage.buckets where id = $1`, [bucket])).rows[0]
      if (!b) return send(res, 400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' })
      if (b.file_size_limit && part.data.length > Number(b.file_size_limit)) return send(res, 413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' })
      const type = part.type || 'application/octet-stream'
      if (b.allowed_mime_types && !b.allowed_mime_types.includes(type)) return send(res, 400, { statusCode: '415', error: 'invalid_mime_type', message: `mime type ${type} is not supported` })
      const id = await asUser(claims, async (c) => (await c.query(`insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3) returning id`, [bucket, name, claims?.sub ?? null])).rows[0].id)
      const file = path.join(FILES, bucket, name)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, part.data)
      fs.writeFileSync(file + '.meta.json', JSON.stringify({ type }))
      return send(res, 200, { Id: id, Key: `${bucket}/${name}` })
    }
    if (req.method === 'DELETE' && (m = p.match(/^object\/([^/]+)$/))) {
      const [, bucket] = m
      const { prefixes = [] } = JSON.parse((await readBody(req)).toString() || '{}')
      const rows = await asUser(claims, async (c) => (await c.query(`delete from storage.objects where bucket_id = $1 and name = any($2) returning name`, [bucket, prefixes])).rows)
      for (const r of rows) { fs.rmSync(path.join(FILES, bucket, r.name), { force: true }); fs.rmSync(path.join(FILES, bucket, r.name) + '.meta.json', { force: true }) }
      return send(res, 200, rows.map((r) => ({ name: r.name, bucket_id: bucket })))
    }
    return send(res, 404, { message: 'unsupported storage route' })
  } catch (e) {
    if (e.code === '42501') return send(res, 403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' })
    return pgErr(res, e)
  }
}

// ------------------------------------------------------------------ Auth subset
async function handleAuth(req, res, url, claims) {
  const p = url.pathname.replace(/^\/auth\/v1\//, '')
  const body = req.method === 'GET' ? {} : JSON.parse((await readBody(req)).toString() || '{}')
  const getUser = async (id) => (await pool.query(`select * from auth.users where id = $1`, [id])).rows[0]

  if (p === 'signup' && req.method === 'POST') {
    const email = String(body.email ?? '').trim().toLowerCase()
    if (!email || String(body.password ?? '').length < 6) return authErr(res, 422, 'Password should be at least 6 characters.', 'weak_password')
    const exists = (await pool.query(`select 1 from auth.users where lower(email) = $1`, [email])).rowCount
    if (exists) return authErr(res, 422, 'User already registered', 'user_already_exists')
    const u = (await pool.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning *`, [email, JSON.stringify(body.data ?? {})])).rows[0]
    await pool.query(`insert into auth_mock.creds values ($1, $2)`, [u.id, hashPw(body.password)])
    return send(res, 200, session(u))
  }
  if (p === 'token' && req.method === 'POST') {
    const grant = url.searchParams.get('grant_type')
    if (grant === 'password') {
      const r = (await pool.query(`select u.*, c.hash from auth.users u join auth_mock.creds c on c.user_id = u.id where lower(u.email) = lower($1)`, [body.email ?? ''])).rows[0]
      if (!r || !checkPw(body.password ?? '', r.hash)) return authErr(res, 400, 'Invalid login credentials', 'invalid_credentials')
      return send(res, 200, session(r))
    }
    if (grant === 'refresh_token') {
      const uid = refreshTokens.get(body.refresh_token)
      const u = uid && (await getUser(uid))
      if (!u) return authErr(res, 400, 'Invalid Refresh Token', 'refresh_token_not_found')
      refreshTokens.delete(body.refresh_token)
      return send(res, 200, session(u))
    }
  }
  if (p === 'user') {
    if (!claims) return authErr(res, 401, 'Missing or invalid session', 'no_authorization')
    const u = await getUser(claims.sub)
    if (!u) return authErr(res, 403, 'User from sub claim in JWT does not exist', 'user_not_found')
    if (req.method === 'PUT') {
      if (body.password) await pool.query(`update auth_mock.creds set hash = $2 where user_id = $1`, [u.id, hashPw(body.password)])
    }
    return send(res, 200, userJson(u))
  }
  if (p === 'logout') return send(res, 204, undefined)
  if (p === 'recover') return send(res, 200, {})
  return authErr(res, 404, `unsupported auth route ${p}`, 'not_found')
}

// ------------------------------------------------------------------ server
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*')
  res.setHeader('Access-Control-Allow-Headers', 'authorization, apikey, x-client-info, content-type, prefer, accept, accept-profile, content-profile, x-upsert, range, x-supabase-api-version, cache-control')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS')
  res.setHeader('Access-Control-Expose-Headers', 'content-range, x-total-count')
  if (req.method === 'OPTIONS') return send(res, 204, undefined)
  const url = new URL(req.url, `http://localhost:${PORT}`)
  const bearer = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  const claims = verifyJwt(bearer)
  try {
    if (url.pathname.startsWith('/auth/v1/')) return await handleAuth(req, res, url, claims)
    if (url.pathname.startsWith('/rest/v1/')) return await handleRest(req, res, url, claims)
    if (url.pathname.startsWith('/storage/v1/')) return await handleStorage(req, res, url, claims)
    if (url.pathname === '/health') return send(res, 200, { ok: true })
    return send(res, 404, { message: 'not found' })
  } catch (e) {
    console.error(e)
    return send(res, 500, { message: String(e.message ?? e) })
  }
})
server.listen(PORT, () => console.log(`local supabase test backend on http://localhost:${PORT} (db ${DB})`))
