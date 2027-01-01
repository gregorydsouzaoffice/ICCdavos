{
const ENDPOINT = '/api/submit';

const $ = s => document.querySelector(s), all = s => document.querySelectorAll(s);

// Gears: the big one follows the scroll, the small one meshes with it.
const TEETH_A = 39, TEETH_B = 18, AT = 2.60054, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const pA = 2*Math.PI/TEETH_A, pB = 2*Math.PI/TEETH_B, deg = r => r*180/Math.PI;
const mesh = a => AT + Math.PI - pB*(.5 - (AT + Math.PI/2 - a)/pA);
const turn = () => {
  const a = still ? 0 : scrollY/1400;
  $('#ringA').setAttribute('transform', `rotate(${deg(a)})`);
  $('#ringB').setAttribute('transform', `rotate(${deg(mesh(a))})`);
  $('#ringC').setAttribute('transform', `rotate(${deg(-a)})`);
  const two = $('#day-2').getBoundingClientRect().top < innerHeight*.45;
  $('.prog').classList.toggle('d2', two);
  all('.days a').forEach((l, i) => { l.classList.toggle('on', two === !!i); two === !!i ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current'); });
};
let tick = 0;
addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; turn(); }); }, { passive: true });
turn();

// Phone menu
const burger = $('.burger'), menu = $('#menu');
const show = o => { menu.classList.toggle('open', o); burger.setAttribute('aria-expanded', o); };
burger.onclick = () => show(!menu.classList.contains('open'));
menu.onclick = () => show(false);
addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });

// Forms
const KINDS = {
  attend: { title: 'Register your Interest to Attend ICC panel discussion in ICC UnDavos Summit 2027', send: 'Register your Interest to Attend',
    thanks: s => `We have received your interest for attending the selected session ‘${s}’. We shall review and get back to you in due course of time over email.` },
  panelist: { title: 'Apply as a Panelist in ICC UnDavos Summit 2027', send: 'Apply as Panelist',
    thanks: s => `We have received your interest for Panelist in the selected session ‘${s}’. We shall review and get back to you in due course of time over email.` }
};
const dlg = $('#dlg'), form = $('#form'), done = $('#done'), err = $('#f-err'), send = $('#f-send');
let kind = 'attend';
const open = (k, s) => {
  kind = k; $('#ft').textContent = KINDS[k].title; send.textContent = KINDS[k].send;
  form.hidden = false; done.hidden = true; err.hidden = true; dlg.classList.remove('sent');
  if (s) $('#f-session').selectedIndex = +s + 1;
  show(false); dlg.showModal(); dlg.scrollTop = 0;
};
all('[data-form]').forEach(b => b.onclick = () => open(b.dataset.form, b.dataset.s));
$('.x').onclick = $('#ok').onclick = () => dlg.close();
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
form.onsubmit = async e => {
  e.preventDefault(); err.hidden = true;
  const entry = Object.fromEntries(new FormData(form));
  send.disabled = true;
  try {
    const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ form: kind, ...entry }) });
    if (!r.ok) throw 0;
  } catch {
    err.textContent = 'Your form was not sent. Please try again, or email chair.mp@indianchamber.net.'; err.hidden = false; return;
  } finally { send.disabled = false; }
  $('#msg').textContent = KINDS[kind].thanks(entry.session);
  form.reset(); form.hidden = true; done.hidden = false; dlg.classList.add('sent'); dlg.scrollTop = 0; done.focus();
};
}
