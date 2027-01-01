// Receives both website forms and emails each entry to the ICC Davos team.
// Settings (Vercel > Project > Settings > Environment Variables):
//   SMTP_USER  mailbox that sends the emails            (required)
//   SMTP_PASS  its app password                         (required)
//   SMTP_HOST  default smtp.gmail.com
//   SMTP_PORT  default 465
//   MAIL_TO    default ankit@mmcconvert.com, shanu@mmcconvert.com
import nodemailer from 'nodemailer';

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
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  try { if (!origin || new URL(origin).host !== host) return reply(403, 'origin'); } catch { return reply(403, 'origin'); }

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

  const { SMTP_USER, SMTP_PASS, SMTP_HOST = 'smtp.gmail.com', SMTP_PORT = '465', MAIL_TO = 'ankit@mmcconvert.com, shanu@mmcconvert.com' } = process.env;
  if (!SMTP_USER || !SMTP_PASS) { console.error('Form email is not set up: add SMTP_USER and SMTP_PASS'); return reply(503, 'setup'); }

  const port = Number(SMTP_PORT);
  const mailer = nodemailer.createTransport({
    host: SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
  });
  try {
    await mailer.sendMail({
      from: { name: 'ICC Davos website', address: SMTP_USER }, to: MAIL_TO, replyTo: entry.email, subject,
      text: [
        `Name : ${entry.name}`, `Organization Name : ${entry.organization}`, `Country : ${entry.country}`,
        `Email : ${entry.email}`, `Phone Number : ${entry.phone}`, `Name of Interested Session : ${data.session}`
      ].join('\n\n')
    });
  } catch (e) { console.error('Form email failed:', e.code || 'unknown', e.responseCode || ''); return reply(502, 'mail'); }
  return reply(200);
}
