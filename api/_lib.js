// Shared by the form and admin functions. Files starting with "_" are not web addresses on Vercel.
import pg from 'pg';

// The tables are created by themselves the first time they are needed.
const SCHEMA = `
create table if not exists submissions (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  form          text not null check (form in ('attend', 'panelist')),
  name          text not null check (length(name) between 1 and 120),
  organization  text not null check (length(organization) between 1 and 160),
  country       text not null check (length(country) between 1 and 80),
  email         text not null check (length(email) between 3 and 160),
  phone         text not null check (length(phone) between 1 and 30),
  session       text not null,
  email_status  text not null default 'pending' check (email_status in ('pending', 'sent', 'failed')),
  review_status text not null default 'new' check (review_status in ('new', 'approved', 'declined')),
  notes         text not null default ''
);
create index if not exists submissions_created_at on submissions (created_at desc);
create table if not exists signin_attempts (
  id         bigint generated always as identity primary key,
  visitor    text not null,
  created_at timestamptz not null default now()
);
create index if not exists signin_attempts_visitor on signin_attempts (visitor, created_at);
`;

export async function connect() {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL.trim(), connectionTimeoutMillis: 8000, query_timeout: 8000 });
  db.on('error', () => {});
  await db.connect();
  return db;
}

// Runs a query. If its table does not exist yet, creates the tables and runs it again.
export async function query(db, text, values) {
  try { return await db.query(text, values); }
  catch (e) {
    if (e.code !== '42P01') throw e;
    await db.query(SCHEMA).catch(() => {}); // another request may be creating them at the same moment
    return db.query(text, values);
  }
}

export function sameOrigin(request) {
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  try { return new URL(request.headers.get('origin')).host === host; } catch { return false; }
}
