// Behind the private page at /admin: sign in, list requests, review them, delete them.
// Settings (Vercel > Project > Settings > Environment Variables):
//   ADMIN_PASSWORD  12 characters or more. Changing it signs everyone out.
//   DATABASE_URL    Neon connection string
import { createHash, createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { connect, query, sameOrigin } from './_lib.js';

const COOKIE = '__Host-icc_admin', HOURS = 12, TRIES = 10, ROWS = 5000;
const json = (status, body, cookie) => {
  const headers = { 'Cache-Control': 'no-store' };
  if (cookie !== undefined) headers['Set-Cookie'] = `${COOKIE}=${cookie}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${cookie ? HOURS * 3600 : 0}`;
  return Response.json(body, { status, headers });
};
const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const secret = () => (process.env.ADMIN_PASSWORD || '').trim();
// Names what is not set up yet, never its value.
const problems = () => [
  !process.env.DATABASE_URL && 'DATABASE_URL is missing',
  !secret() ? 'ADMIN_PASSWORD is missing' : secret().length < 12 && 'ADMIN_PASSWORD is shorter than 12 characters'
].filter(Boolean);

let key, keyFor; // the signing key comes from the password, and is worked out once
const sign = text => {
  const password = secret();
  if (keyFor !== password) { key = scryptSync(password, 'icc-davos-admin', 32); keyFor = password; }
  return createHmac('sha256', key).update(text).digest('hex');
};
const signedIn = request => {
  const cookie = (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
  const [until, mark] = (cookie || '').slice(COOKIE.length + 1).split('.');
  return /^\d{13}$/.test(until) && Number(until) > Date.now() && Boolean(mark) && same(mark, sign('session' + until));
};

async function withDb(work) {
  let db;
  try { db = await connect(); return await work(db); }
  catch (e) { console.error('Admin request failed:', e.code || e.message); return json(502, { error: 'database' }); }
  finally { if (db) await db.end().catch(() => {}); }
}

export async function GET(request) {
  if (problems().length) return json(503, { error: 'setup', problems: problems() });
  if (!signedIn(request)) return json(401, { error: 'signin' });
  return withDb(async db => {
    const { rows } = await query(db, `select id::int, created_at, form, name, organization, country, email, phone, session, email_status, review_status, notes from submissions order by id desc limit ${ROWS}`);
    return json(200, { rows });
  });
}

export async function POST(request) {
  if (!sameOrigin(request)) return json(403, { error: 'origin' });
  if (problems().length) return json(503, { error: 'setup', problems: problems() });
  let data;
  try {
    const raw = await request.text();
    if (raw.length > 12000) return json(413, { error: 'size' });
    data = JSON.parse(raw);
  } catch { return json(400, { error: 'json' }); }
  if (!data || typeof data !== 'object') return json(400, { error: 'json' });

  if (data.action === 'signin') return signIn(request, String(data.password ?? ''));
  if (data.action === 'signout') return json(200, { ok: true }, '');
  if (!signedIn(request)) return json(401, { error: 'signin' });
  if (!Number.isSafeInteger(data.id) || data.id < 1) return json(400, { error: 'id' });

  if (data.action === 'review') {
    if (!['new', 'approved', 'declined'].includes(data.status)) return json(400, { error: 'status' });
    return change('update submissions set review_status = $2 where id = $1', [data.id, data.status]);
  }
  if (data.action === 'note') {
    const notes = String(data.notes ?? '').replace(/\u0000/g, '').trim();
    if (notes.length > 2000) return json(400, { error: 'notes' });
    return change('update submissions set notes = $2 where id = $1', [data.id, notes]);
  }
  if (data.action === 'delete') return change('delete from submissions where id = $1', [data.id]);
  return json(400, { error: 'action' });
}

const change = (text, values) => withDb(async db => {
  const { rowCount } = await query(db, text, values);
  return rowCount ? json(200, { ok: true }) : json(404, { error: 'gone' });
});

// At most 10 wrong passwords per visitor in 15 minutes. Each try is counted before the password is checked.
function signIn(request, password) {
  const address = request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  const visitor = sign('visitor' + address).slice(0, 32);
  return withDb(async db => {
    await query(db, "delete from signin_attempts where created_at < now() - interval '15 minutes'");
    await db.query('insert into signin_attempts (visitor) values ($1)', [visitor]);
    const { rows } = await db.query('select count(*)::int as tries from signin_attempts where visitor = $1', [visitor]);
    if (rows[0].tries > TRIES) return json(429, { error: 'wait' });
    if (password.length > 500 || !same(password.trim(), secret())) return json(401, { error: 'password' });
    await db.query('delete from signin_attempts where visitor = $1', [visitor]);
    const until = String(Date.now() + HOURS * 3600e3);
    return json(200, { ok: true }, `${until}.${sign('session' + until)}`);
  });
}
