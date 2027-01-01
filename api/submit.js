// Receives both website forms, saves each entry, and emails it to the ICC Davos team.
// Settings (Vercel > Project > Settings > Environment Variables):
//   DATABASE_URL  Neon connection string, to save entries
//   SMTP_USER  mailbox that sends the emails
//   SMTP_PASS  its app password
//   SMTP_HOST  default smtp.gmail.com
//   SMTP_PORT  default 465
//   MAIL_TO    default ankit@mmcconvert.com, shanu@mmcconvert.com
import nodemailer from 'nodemailer';
import { connect, query, sameOrigin } from './_lib.js';

const SUBJECTS = {
  attend: 'ICC Davos Attendance Form Submitted',
  panelist: 'ICC Davos Panelist Form Submitted'
};
const SESSIONS = [
  'Physical Intelligence : Robotics, Automation and the Machine Economy',
  'Health Care : Investment, Innovation and Access',
  'Energy : Powering the Next Industrial Economy',
  'Artificial Intelligence : From Innovation to Economic Impact'
];
const FIELDS = { name: 120, organization: 160, country: 80, email: 160, phone: 30 };
const reply = (status, error) => Response.json(error ? { ok: false, error } : { ok: true }, { status });

export async function POST(request) {
  if (!sameOrigin(request)) return reply(403, 'origin');

  let data;
  try {
    const raw = await request.text();
    if (raw.length > 8000) return reply(413, 'size');
    data = JSON.parse(raw);
  } catch { return reply(400, 'json'); }
  if (!data || typeof data !== 'object' || data.leave_blank) return reply(400, 'form');

  const subject = Object.hasOwn(SUBJECTS, data.form) ? SUBJECTS[data.form] : null, entry = {};
  for (const [key, max] of Object.entries(FIELDS)) {
    const value = String(data[key] ?? '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();
    if (!value || value.length > max) return reply(400, key);
    entry[key] = value;
  }
  if (!subject || !SESSIONS.includes(data.session)) return reply(400, 'session');
  if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(entry.email)) return reply(400, 'email');

  const { DATABASE_URL, SMTP_USER, SMTP_PASS } = process.env;
  const canMail = Boolean(SMTP_USER && SMTP_PASS);
  if (!DATABASE_URL && !canMail) { console.error('Forms are not set up: add DATABASE_URL, or SMTP_USER and SMTP_PASS'); return reply(503, 'setup'); }

  const row = { form: data.form, ...entry, session: data.session };
  let db = null, id = null, mailed = false;
  try {
    // 1. Save the entry first, so a failed email loses nothing.
    if (DATABASE_URL) {
      try {
        db = await connect();
        const saved = await save(db, row);
        id = saved.rows[0].id;
      } catch (e) { console.error('Saving the entry failed:', e.code || 'unknown'); }
    }
    // 2. Email it to the team.
    if (canMail) {
      const mailer = transport();
      try { await send(mailer, row); mailed = true; }
      catch (e) { console.error('Form email failed:', e.code || 'unknown', e.responseCode || ''); }
      if (id) {
        try {
          await db.query('update submissions set email_status = $1 where id = $2', [mailed ? 'sent' : 'failed', id]);
          if (mailed) await resend(db, mailer);
        } catch (e) { console.error('Updating the email status failed:', e.code || 'unknown'); }
      }
    }
  } finally { if (db) await db.end().catch(() => {}); }
  return id || mailed ? reply(200) : reply(502, 'failed');
}

const save = (db, row) => query(db,
  'insert into submissions (form, name, organization, country, email, phone, session) values ($1, $2, $3, $4, $5, $6, $7) returning id',
  [row.form, row.name, row.organization, row.country, row.email, row.phone, row.session]);

function transport() {
  const { SMTP_USER: user, SMTP_PASS: pass, SMTP_HOST: host = 'smtp.gmail.com', SMTP_PORT = '465' } = process.env;
  const port = Number(SMTP_PORT);
  return nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: port !== 465, auth: { user, pass },
    connectionTimeout: 6000, greetingTimeout: 6000, socketTimeout: 8000
  });
}

function send(mailer, row) {
  return mailer.sendMail({
    from: { name: 'ICC Davos website', address: process.env.SMTP_USER },
    to: process.env.MAIL_TO || 'ankit@mmcconvert.com, shanu@mmcconvert.com',
    replyTo: row.email, subject: SUBJECTS[row.form],
    text: [
      `Name : ${row.name}`, `Organization Name : ${row.organization}`, `Country : ${row.country}`,
      `Email : ${row.email}`, `Phone Number : ${row.phone}`, `Name of Interested Session : ${row.session}`
    ].join('\n\n')
  });
}

// Once email works again, send up to two earlier entries whose email failed or never went out.
// The row lock stops two visitors' requests from sending the same one.
async function resend(db, mailer) {
  await db.query('begin');
  try {
    const { rows } = await db.query("select * from submissions where email_status = 'failed' or (email_status = 'pending' and created_at < now() - interval '2 minutes') order by id limit 2 for update skip locked");
    for (const row of rows) {
      await send(mailer, row);
      await db.query("update submissions set email_status = 'sent' where id = $1", [row.id]);
    }
  } catch (e) { console.error('Resending an earlier email failed:', e.code || 'unknown'); }
  await db.query('commit');
}
