{
const $ = s => document.querySelector(s);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const short = s => s.split(' : ')[0];
const PANELS = ['Physical Intelligence', 'Health Care', 'Energy', 'Artificial Intelligence'];
const KINDS = { all: 'Everyone', attend: 'Attending', panelist: 'Panelists' };
const KIND = { attend: 'Wants to attend', panelist: 'Wants to be a panelist' };
const STATES = { new: 'New', approved: 'Approved', declined: 'Declined' };
const MAIL = { sent: 'Sent to the team', failed: 'Not sent, will be tried again', pending: 'Not sent yet' };
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const full = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

let rows = [], want = { kind: 'all', panel: 'all', state: 'all', find: '' }, loaded = 0;
const open = new Set(), drafts = new Map();

async function ask(body) {
  let r;
  try { r = await fetch('/api/admin', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); }
  catch { throw 'offline'; }
  const data = await r.json().catch(() => ({}));
  if (data.error === 'setup' && data.problems) WHY.setup = `This page is not set up yet: ${data.problems.join(', and ')}. Fix it in Vercel under Settings, Environment Variables, then redeploy.`;
  if (!r.ok) throw data.error || 'unknown';
  return data;
}
const WHY = {
  offline: 'You seem to be offline. Check your connection, then try again.',
  database: 'The database did not answer. Try again in a moment.',
  gone: 'Someone has already deleted this request. Press Refresh to update the list.',
  password: 'That password is not right.',
  wait: 'Too many tries. Wait 15 minutes, then try again.',
  setup: 'This page is not set up yet. In Vercel, add DATABASE_URL and an ADMIN_PASSWORD of 12 characters or more, then redeploy.'
};
const why = e => WHY[e] || 'Something went wrong. Try again.';
const say = (where, text) => { $(where).textContent = text || ''; $(where).hidden = !text; };

// Sign in
function door(error) {
  rows = []; open.clear(); drafts.clear(); $('#rows').replaceChildren();
  $('#desk').hidden = true; $('#door').hidden = false; $('#door').classList.remove('ok'); if ($('#sure').open) $('#sure').close();
  say('#door-err', error); $('#pass').focus();
}
$('#signin').onsubmit = async e => {
  e.preventDefault(); const b = e.submitter || $('#signin button'); b.disabled = true; say('#door-err');
  try { await ask({ action: 'signin', password: $('#pass').value }); $('#door').classList.add('ok'); $('#pass').value = ''; await load(); }
  catch (x) { say('#door-err', why(x)); $('#pass').select(); }
  finally { b.disabled = false; }
};
$('#signout').onclick = async () => { try { await ask({ action: 'signout' }); door(); } catch (x) { say('#desk-err', why(x)); } };

// List
async function load() {
  const data = await ask(); rows = data.rows; loaded = Date.now();
  $('#door').hidden = true; $('#desk').hidden = false; say('#desk-err'); draw();
}
const fail = x => x === 'signin' ? door('You have been signed out. Sign in again.') : say('#desk-err', why(x));
$('#refresh').onclick = async e => { e.target.disabled = true; try { await load(); } catch (x) { fail(x); } e.target.disabled = false; };
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#desk').hidden && !drafts.size && !$('#sure').open && Date.now() - loaded > 60e3) load().catch(fail); });

const fits = (r, skip) =>
  (skip === 'kind' || want.kind === 'all' || r.form === want.kind) &&
  (skip === 'panel' || want.panel === 'all' || short(r.session) === want.panel) &&
  (skip === 'state' || want.state === 'all' || r.review_status === want.state) &&
  (!want.find || [r.name, r.organization, r.country, r.email, r.phone, r.notes].join(' ').toLowerCase().includes(want.find));
const sum = (by, test) => rows.filter(r => fits(r, by) && test(r)).length;

function controls() {
  const kinds = $('#kinds');
  if (!kinds.children.length) for (const k in KINDS) kinds.append(make('button', { type: 'button', onclick: () => { want.kind = k; draw(); } }, KINDS[k], make('b')));
  Object.keys(KINDS).forEach((k, i) => { const b = kinds.children[i]; b.setAttribute('aria-pressed', want.kind === k); b.lastChild.textContent = sum('kind', r => k === 'all' || r.form === k); });
  const box = $('#filters');
  const groups = [['panel', 'Panel', [['all', 'All panels'], ...PANELS.map(p => [p, p])], r => short(r.session)], ['state', 'Status', [['all', 'Any status'], ...Object.entries(STATES)], r => r.review_status]];
  if (!box.children.length) for (const [by, title, list] of groups) box.append(make('fieldset', {}, make('legend', {}, title), ...list.map(([v, t]) =>
    make('label', { className: 'pick' }, make('input', { type: 'radio', name: by, value: v, onchange: () => { want[by] = v; draw(); } }), make('span', {}, t), make('span')))));
  groups.forEach(([by, , list, get], g) => list.forEach(([v], i) => {
    const l = box.children[g].children[i + 1]; l.firstChild.checked = want[by] === v; l.lastChild.textContent = sum(by, r => v === 'all' || get(r) === v);
  }));
  const on = (want.panel !== 'all') + (want.state !== 'all'); $('#more').textContent = on ? `Filters (${on})` : 'Filters';
}
function draw() {
  controls();
  const list = rows.filter(r => fits(r));
  $('#rows').replaceChildren(...list.map(item));
  $('#count').textContent = !list.length ? '' : `${list.length} ${list.length === 1 ? 'request' : 'requests'}, newest first`;
  $('#none').hidden = !!list.length; $('#export').disabled = !list.length; $('#clear').hidden = !rows.length;
  $('#none-h').textContent = rows.length ? 'No requests match' : 'No requests yet';
  $('#none-p').textContent = rows.length ? 'Try another panel, status or search.' : 'They appear here when someone fills in a form on the website.';
}
$('#find').oninput = e => { want.find = e.target.value.trim().toLowerCase(); draw(); };
$('#clear').onclick = () => { want = { kind: 'all', panel: 'all', state: 'all', find: '' }; $('#find').value = ''; draw(); $('#find').focus(); };
$('#more').onclick = e => e.target.setAttribute('aria-expanded', $('#filters').classList.toggle('open'));

function item(r) {
  const tag = make('span', { className: 'tag ' + r.review_status }, STATES[r.review_status]), at = new Date(r.created_at);
  const box = make('details', { className: 'req', open: open.has(r.id) },
    make('summary', {}, make('span', {}, make('strong', {}, r.name), make('small', {}, `${r.organization}, ${r.country}`)),
      make('span', { className: 'what' }, KIND[r.form], make('small', {}, short(r.session))), tag, make('time', { className: 'on', dateTime: r.created_at }, day.format(at))));
  const fill = () => { if (box.children.length === 1) box.append(body(r, at, tag, box)); };
  if (box.open) fill();
  box.ontoggle = () => { if (box.open) { open.add(r.id); fill(); } else open.delete(r.id); };
  return box;
}
function body(r, at, tag, box) {
  const digits = r.phone.replace(/\D/g, '').replace(/^00/, ''), abroad = /^\s*(\+|00)/.test(r.phone), name = r.name;
  const facts = [['Panel', r.session.replace(' : ', ': ')], ['Email', r.email], ['Phone', r.phone], ['Received', full.format(at)], ['Team email', MAIL[r.email_status]]];
  const subject = r.form === 'attend' ? 'Your request to attend the ICC Summit at Davos' : 'Your panelist application for the ICC Summit at Davos';
  const links = make('div', { className: 'acts links' },
    make('a', { className: 'btn', href: `mailto:${encodeURIComponent(r.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}` }, 'Email'),
    make('a', { className: 'btn', href: 'tel:' + (abroad ? '+' : '') + digits }, 'Call'));
  if (abroad && digits.length > 7) links.append(make('a', { className: 'btn', href: 'https://wa.me/' + digits, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'));

  const id = 'note-' + r.id, text = make('textarea', { id, maxLength: 2000, value: drafts.get(r.id) ?? r.notes }), told = make('output', {}), save = make('button', { className: 'btn', type: 'button' }, 'Save note');
  const dirty = () => { const d = text.value.trim() !== r.notes; d ? drafts.set(r.id, text.value) : drafts.delete(r.id); save.disabled = !d; };
  text.oninput = () => { told.textContent = ''; dirty(); }; dirty();
  save.onclick = async () => { const notes = text.value.trim(); save.disabled = true; try { await ask({ action: 'note', id: r.id, notes }); r.notes = notes; told.textContent = 'Saved'; say('#desk-err'); } catch (x) { told.textContent = x === 'signin' ? '' : 'Not saved. ' + why(x); if (x === 'signin') return fail(x); } dirty(); };

  const judge = make('div', { className: 'judge' });
  const move = async (status, e) => {
    judge.querySelectorAll('button').forEach(b => b.disabled = true);
    try { await ask({ action: 'review', id: r.id, status }); r.review_status = status; tag.className = 'tag ' + status; tag.textContent = STATES[status]; say('#desk-err'); controls(); }
    catch (x) { fail(x); if (x !== 'signin') $('#desk-err').scrollIntoView({ block: 'center' }); }
    buttons(); judge.firstChild.focus();
  };
  const buttons = () => judge.replaceChildren(
    ...[['approved', 'Approve'], ['declined', 'Decline'], ['new', 'Move back to new']].filter(([s]) => s !== r.review_status).map(([s, t]) => make('button', { className: 'btn' + (s === 'approved' ? ' navy' : ''), type: 'button', onclick: () => move(s) }, t)),
    make('button', { className: 'btn del', type: 'button', onclick: () => remove(r, box) }, 'Delete'),
    make('p', {}, `Approving or declining does not message ${name}. Use Email to reply.`));
  buttons();
  return make('div', { className: 'body' }, make('dl', {}, ...facts.flatMap(([k, v]) => [make('dt', {}, k), make('dd', {}, v)])),
    make('div', { className: 'note' }, make('label', { htmlFor: id }, 'Notes for the team'), text, make('div', {}, save, told)), links, judge);
}

// Delete
const sure = $('#sure'); let doomed = null;
const remove = (r, box) => { doomed = r; $('#sure-p').textContent = `${r.name}, ${r.organization}. This cannot be undone.`; sure.showModal(); $('#sure-no').focus(); };
$('#sure-no').onclick = () => sure.close();
$('#sure-yes').onclick = async e => {
  const r = doomed; e.target.disabled = true;
  try { await ask({ action: 'delete', id: r.id }); sure.close(); rows = rows.filter(x => x !== r); open.delete(r.id); drafts.delete(r.id); say('#desk-err'); draw(); $('#find').focus({ preventScroll: true }); }
  catch (x) { sure.close(); fail(x); if (x !== 'signin') $('#desk-err').scrollIntoView({ block: 'center' }); }
  e.target.disabled = false;
};

// Export what is on screen. Text that a spreadsheet would run as a formula gets a leading apostrophe.
$('#export').onclick = () => {
  const cell = v => { v = String(v); if (/^[\s]*[=+\-@]/.test(v) || /^[\t\r]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const head = ['Received', 'Request', 'Status', 'Name', 'Organization', 'Country', 'Email', 'Phone', 'Session', 'Notes'];
  const lines = rows.filter(r => fits(r)).map(r => [full.format(new Date(r.created_at)), KIND[r.form], STATES[r.review_status], r.name, r.organization, r.country, r.email, r.phone, r.session, r.notes]);
  const url = URL.createObjectURL(new Blob(['\ufeff' + [head, ...lines].map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const d = new Date(), stamp = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  make('a', { href: url, download: `icc-davos-requests-${stamp}.csv` }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
};

addEventListener('beforeunload', e => { if (drafts.size) e.preventDefault(); });
load().catch(x => door(x === 'signin' ? '' : why(x)));
}
