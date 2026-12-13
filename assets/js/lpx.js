/* ============ D7Tec · campaign landing pages, second set (pages built with "kit": "x") ============
   Each page has its own look and one extra way into the lead form. Everything here is optional and
   keyed on the markup, so a page only gets the behaviour it asks for:
     button[data-stage]      the stage as buttons instead of the select (lead.js sets the value)
     [data-level-title]      a heading that follows the chosen stage
     [data-step]             a three-part progress row: stage, link, email
     [data-calc]             the "scale math" sliders; the numbers go into the lead as a note
     [role="tab"]            one case study at a time
     .xsticky, .xdock        calls to action that step aside while the form is on screen
   Every event carries lp_variant = "lp_<name>". */
import { track } from './site.js';
import { setVariant } from './analytics.js';
import { initLeadForm } from './lead.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-still');

document.documentElement.classList.remove('pv');   // boot.js holds the headline back on ?focus= URLs; these pages have no variants
const name = document.body.dataset.lp || '';
if (name) setVariant('lp_' + name);

initLeadForm();

const form = $('#ctForm'), contact = $('#contact');
const ctStage = $('#ctStage'), ctLink = $('#ctLink'), ctEmail = $('#ctEmail');

/* ---------- the stage as buttons ---------- */
const stageBtns = $$('button[data-stage]');
const levelTitle = $('[data-level-title]');
const steps = $$('[data-step]');
const emailOK = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

function sync() {
  if (!form) return;
  const stage = ctStage.value;
  stageBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.stage === stage)));
  document.body.classList.toggle('has-stage', !!stage);
  if (levelTitle) {
    const b = stageBtns.find(x => x.dataset.stage === stage && x.dataset.line);
    levelTitle.textContent = b ? b.dataset.line : levelTitle.dataset.levelTitle;
  }
  const done = { stage: !!stage, link: !!ctLink.value.trim() || stage === 'Pre-launch', email: emailOK(ctEmail.value.trim()) };
  steps.forEach(s => s.classList.toggle('is-done', !!done[s.dataset.step]));
  const bar = $('[data-progress]');
  if (bar) bar.style.setProperty('--p', Object.values(done).filter(Boolean).length / 3);
}
/* after a stage is picked, the next empty field is the next thing to do */
function toForm() {
  const next = !ctLink.value.trim() && ctStage.value !== 'Pre-launch' ? ctLink : ctEmail;
  const r = form.getBoundingClientRect();
  const onScreen = r.top >= 0 && r.top < innerHeight * .6;
  if (!onScreen) contact.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
  setTimeout(() => next.focus({ preventScroll: true }), onScreen || still() ? 0 : 500);
}
if (form) {
  stageBtns.forEach(b => b.addEventListener('click', () => { sync(); toForm(); }));   // lead.js has set the value by now
  form.addEventListener('input', sync);
  form.addEventListener('change', sync);
  form.addEventListener('reset', () => setTimeout(sync));
  /* lead.js validates first. If the stage is missing and this page hides the select, point at the buttons. */
  form.addEventListener('submit', () => {
    setTimeout(sync);
    const field = ctStage.closest('.field');
    if (ctStage.getAttribute('aria-invalid') !== 'true' || !stageBtns.length || getComputedStyle(field).display !== 'none') return;
    const first = stageBtns.find(b => contact.contains(b)) || stageBtns[0];
    const group = first.parentElement;
    group.classList.remove('is-nudge'); void group.offsetWidth; group.classList.add('is-nudge');
    first.focus();
  });
  sync();
}

/* ---------- scale math: three sliders, one receipt ---------- */
const calc = $('[data-calc]');
if (calc && form) {
  const SPEND = [5e3, 1e4, 2e4, 3e4, 4e4, 5e4, 7.5e4, 1e5, 1.5e5, 2e5, 3e5, 4e5, 5e5, 7.5e5, 1e6, 1.5e6, 2e6];
  const kSpend = $('#kSpend'), kCpi = $('#kCpi'), kRoas = $('#kRoas'), noteLine = $('[data-calc-note]');
  const usd = n => '$' + Math.round(n).toLocaleString('en-US');
  const num = n => Math.round(n).toLocaleString('en-US');
  const set = (k, v) => $$('[data-o="' + k + '"]').forEach(el => { el.textContent = v; });
  const note = document.createElement('input');
  note.type = 'hidden'; note.name = 'note';
  form.appendChild(note);
  let touched = false;
  function run() {
    const spend = SPEND[+kSpend.value], cpi = +kCpi.value, roas = +kRoas.value;
    set('spend', usd(spend)); set('cpi', '$' + cpi.toFixed(2)); set('roas', roas + '%');
    set('installs', num(spend / cpi));
    set('back', usd(spend * roas / 100));
    set('point', usd(spend / 100));
    set('cpi10', '+' + num(spend / (cpi - .1) - spend / cpi));
    kSpend.setAttribute('aria-valuetext', usd(spend) + ' a month');
    kCpi.setAttribute('aria-valuetext', '$' + cpi.toFixed(2));
    kRoas.setAttribute('aria-valuetext', roas + ' percent');
    [kSpend, kCpi, kRoas].forEach(k => k.style.setProperty('--v', (k.value - k.min) / (k.max - k.min)));
    if (!touched) return;
    const line = usd(spend) + ' a month, CPI $' + cpi.toFixed(2) + ', D30 ROAS ' + roas + '%';
    note.value = 'Scale math: ' + line;
    if (noteLine) { noteLine.textContent = 'Goes with your message: ' + line + '.'; noteLine.hidden = false; }
  }
  calc.addEventListener('input', () => {
    if (!touched) { touched = true; track('calc_use', {}); }
    run();
  });
  form.addEventListener('reset', () => setTimeout(run));   // a sent form clears the note; keep it in step with the sliders
  run();
}

/* ---------- case studies as tabs: all three are in the page, one is shown at a time ---------- */
const tabs = $$('[role="tab"]');
if (tabs.length) {
  const list = tabs[0].parentElement;
  list.hidden = false;
  const pick = (t, focus) => {
    tabs.forEach(x => {
      const on = x === t;
      x.setAttribute('aria-selected', String(on));
      x.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(x.getAttribute('aria-controls'));
      panel.hidden = !on;
      if (on && !still()) { panel.classList.remove('is-flip'); void panel.offsetWidth; panel.classList.add('is-flip'); }
    });
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { pick(t); track('case_select', { case_name: t.textContent.trim() }); });
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); }
    });
  });
  tabs.forEach((x, i) => { x.tabIndex = i ? -1 : 0; if (i) document.getElementById(x.getAttribute('aria-controls')).hidden = true; });
}

/* ---------- calls to action that step aside while the form is on screen ---------- */
const floats = $$('.xsticky,.xdock');
if (floats.length && contact && 'IntersectionObserver' in window) {
  /* watch the form, and the place the call to action leads to when that is somewhere else */
  const href = floats[0].getAttribute('href') || '';
  const goal = href.length > 1 && href !== '#contact' ? $(href) : null;
  const seen = new Set();
  const io = new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); });
    floats.forEach(f => f.classList.toggle('is-off', seen.size > 0));
  }, { rootMargin: '0px 0px -72px 0px' });
  [contact, goal].filter(Boolean).forEach(el => io.observe(el));
}
