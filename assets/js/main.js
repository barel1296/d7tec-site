/* ============ D7Tec · home page behaviour ============
   sticky local bar, pinned stage story, first-view drawings and count-ups,
   PPC headline variants and the lead form */
import { CONFIG } from './config.js';
import { track } from './site.js';
import { trackLead, getAttribution, setVariant } from './analytics.js';
import { motionOff } from './a11y.js';
import { t, LANG } from './i18n.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const root = document.documentElement;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* replay a one-shot CSS animation that hangs on a class */
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

/* ---------- PPC message match: ?focus=<key> swaps the hero copy for the matching ad group ----------
   Allow-listed copy only (nothing from the URL is ever written into the page). Keys are listed in SETUP.md.
   boot.js hides the default headline (html.pv) until the swap is done, so it never flashes. */
const VARIANTS = {
  ua:         { h1: t('Mobile game user acquisition that scales.'), sub: 'Meta. Google. TikTok. AppLovin. Unity. Apple Ads.', pitch: t('Managed UA, from soft launch to profitable scale.') },
  creative:   { h1: t('Mobile game ad creatives that win.'), sub: t('Video. UGC. Playables. Concepts. Testing.'), pitch: t('A creative lab built around testing, not opinions.') },
  aso:        { h1: t('ASO for mobile games.'), sub: t('Keywords. Screenshots. Custom product pages. Localization.'), pitch: t('Turn store visits into installs.') },
  softlaunch: { h1: t('Soft launch your mobile game.'), sub: t('KPI validation. Creative testing. CPI/LTV testing.'), pitch: t('Know your numbers before you scale.'), stage: 'Soft launch' },
  launch:     { h1: t('Launch your mobile game.'), sub: t('Market research. GTM strategy. Tracking setup.'), pitch: t('From pre-launch to profitable scale.'), stage: 'Pre-launch' }
};
const focusKey = (new URLSearchParams(location.search).get('focus') || '').toLowerCase();
const variant = Object.prototype.hasOwnProperty.call(VARIANTS, focusKey) ? VARIANTS[focusKey] : null;
if (variant) {
  const h = $('.h1-main'), s = $('.h1-sub'), p = $('.pitch');
  if (h) h.textContent = variant.h1;
  if (s) s.textContent = variant.sub;
  if (p) p.textContent = variant.pitch;
  setVariant(focusKey);
}
root.classList.remove('pv');

/* ---------- local bar and the stage story ---------- */
const bar = $('.localbar');
const chapterEl = $('[data-chapter]', bar);
const named = $$('main section[aria-label]');            // the bar names the chapter you are in
const toned = $$('main [data-tone], footer[data-tone]');   // and takes the tone of the chapter under it
const spy = $$('.lb-links a', bar);

const story = $('[data-story]');
const frame = $('.story-frame', story);
const seg = $('.seg', story);
const tabs = $$('a', seg);
const stages = $$('.stage', story);
const screens = stages.map(s => $('.scr', s));
const homes = screens.map(s => s.parentNode);
const last = stages.length - 1;
const pinQ = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 620px)');
let pinned = false, step = 1, active = -1, lastY = scrollY;

function setActive(i) {
  if (i === active) return;
  /* the incoming stage arrives from the side you scrolled from, and the thumb follows */
  story.style.setProperty('--dir', active >= 0 && i < active ? -1 : 1);
  seg.style.setProperty('--i', i);
  active = i;
  stages.forEach((s, k) => s.classList.toggle('is-active', k === i));
  screens.forEach((s, k) => s.classList.toggle('is-on', k === i));
  tabs.forEach((a, k) => { if (k === i) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current'); });
}
function measure() {
  if (pinned) step = Math.max(1, (story.offsetHeight - frame.offsetHeight) / last);
}
function update() {
  const bh = bar.offsetHeight, vh = innerHeight;
  const dir = scrollY < lastY ? -1 : 1;
  lastY = scrollY;
  let current = named[0], tone = 'light';
  named.forEach(s => { if (s.getBoundingClientRect().top <= vh * 0.4) current = s; });
  toned.forEach(s => {
    const r = s.getBoundingClientRect();
    if (r.top <= bh / 2 && r.bottom > bh / 2) tone = s.getAttribute('data-tone');
  });
  const label = current.getAttribute('aria-label');
  if (chapterEl.textContent !== label) {
    chapterEl.textContent = label;
    if (!motionOff()) { chapterEl.style.setProperty('--d', dir); replay(chapterEl, 'is-swap'); }
  }
  if (bar.getAttribute('data-tone') !== tone) bar.setAttribute('data-tone', tone);
  spy.forEach(a => {
    if (a.getAttribute('href') === '#' + current.id) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  if (pinned) {
    setActive(clamp(Math.round((bh - story.getBoundingClientRect().top) / step), 0, last));
  } else {
    let k = 0;
    stages.forEach((s, j) => { if (s.getBoundingClientRect().top <= vh * 0.5) k = j; });
    setActive(k);
  }
}
/* the story pins only with motion allowed and enough height; otherwise it is four plain rows */
function applyPin() {
  const want = pinQ.matches && !root.classList.contains('a11y-still') && !!(window.CSS && CSS.supports && CSS.supports('position', 'sticky'));
  if (want !== pinned) {
    pinned = want;
    story.classList.toggle('is-pinned', pinned);
    screens.forEach((s, k) => (pinned ? homes[0] : homes[k]).appendChild(s));
    if (active < 0) setActive(0);
  }
  measure();
  update();
}
function goTo(i) {
  i = clamp(i, 0, last);
  if (pinned) {
    const top = story.getBoundingClientRect().top + scrollY - bar.offsetHeight + i * step;
    scrollTo({ top: Math.round(top) + 1, behavior: 'instant' });
    setActive(i);
  } else {
    stages[i].scrollIntoView();
  }
  return i;
}
seg.addEventListener('click', e => {
  const a = e.target.closest('a');
  if (!a) return;
  const cta = $('[data-stage]', stages[tabs.indexOf(a)]);
  track('stage_tab', { stage: cta ? cta.dataset.stage : '' });
  if (!pinned) return;
  e.preventDefault();
  goTo(tabs.indexOf(a));
});
seg.addEventListener('keydown', e => {
  const i = tabs.indexOf(document.activeElement);
  if (i < 0) return;
  let n;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = i + 1;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = i - 1;
  else if (e.key === 'Home') n = 0;
  else if (e.key === 'End') n = last;
  else return;
  e.preventDefault();
  tabs[goTo(n)].focus({ preventScroll: true });
});
addEventListener('scroll', update, { passive: true });
addEventListener('resize', () => { measure(); update(); });
pinQ.addEventListener('change', applyPin);
document.addEventListener('d7:a11y', applyPin);   // "Stop motion" and text size in the accessibility menu
applyPin();

/* ---------- phone menu: closes after a choice, on an outside press and on Escape ---------- */
const menu = $('.menu');
menu.addEventListener('click', e => { if (e.target.closest('a')) menu.open = false; });
document.addEventListener('click', e => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus(); } });

/* ---------- hero phone: today's spend keeps ticking while it is on screen (sample account) ---------- */
const today = $('#mToday');
if (today && 'IntersectionObserver' in window) {
  let spend = 31420, onScreen = false;
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(today);
  setInterval(() => {
    if (!onScreen || document.hidden || motionOff() || spend > 39800) return;
    spend += 60 + Math.random() * 140;
    today.textContent = '$' + (spend / 1000).toFixed(1) + 'K';
  }, 1600);
}

/* ---------- first time in view: drawings start and figures count up ----------
   Nothing is hidden beforehand, so without this script, or with motion off, every figure simply shows its final value. */
if (!motionOff() && 'IntersectionObserver' in window) {
  const prepCount = el => {
    const text = el.textContent.trim();
    const m = text.match(/^([^\d]*)(\d[\d,]*(?:\.\d+)?)(.*)$/);
    if (!m) return null;
    /* the real value stays in the page for assistive tech; only a visual copy counts */
    const sr = document.createElement('data'), vis = document.createElement('data');
    sr.className = 'vh'; sr.value = text; sr.textContent = text;
    vis.value = text; vis.setAttribute('aria-hidden', 'true'); vis.textContent = text;
    el.textContent = '';
    el.append(sr, vis);
    return {
      el: vis, text, pre: m[1], suf: m[3],
      to: parseFloat(m[2].replace(/,/g, '')),
      from: parseFloat(el.getAttribute('data-from') || '0'),
      dec: (m[2].split('.')[1] || '').length,
      delay: parseFloat(el.getAttribute('data-delay') || '0')
    };
  };
  const runCount = c => {
    let t0 = null;
    const dur = 1400, fmt = v => c.pre + v.toFixed(c.dec) + c.suf;
    const tick = now => {
      if (t0 === null) t0 = now;
      const p = clamp((now - t0 - c.delay) / dur, 0, 1);
      c.el.textContent = fmt(c.from + (c.to - c.from) * (1 - Math.pow(1 - p, 4)));
      if (p < 1 && !root.classList.contains('a11y-still')) { requestAnimationFrame(tick); return; }
      c.el.textContent = c.text;
      c.el.classList.remove('is-counting');
    };
    c.el.classList.add('is-counting');
    c.el.textContent = fmt(c.from);
    requestAnimationFrame(tick);
  };
  const counts = new WeakMap();
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    if (!en.isIntersecting) return;
    io.unobserve(en.target);
    en.target.classList.add('is-in');
    (counts.get(en.target) || []).forEach(runCount);
  }));
  $$('[data-in]').forEach(el => {
    const sel = el.getAttribute('data-in');
    if (sel) $$(sel, el).forEach((c, i) => c.style.setProperty('--i', i));
    counts.set(el, $$('[data-count]', el).map(prepCount).filter(Boolean));
    io.observe(el);
  });
}

/* ---------- lead form: validation, draft autosave, quiet bot checks, email delivery, conversion ---------- */
const form = $('#ctForm'), msg = $('#formMsg');
const ctEmail = $('#ctEmail'), ctLink = $('#ctLink'), ctStage = $('#ctStage');
const packInput = $('#packInput'), formPack = $('#formPack'), draftNote = $('#draftNote');
const packName = $('b', formPack);
const DRAFT_KEY = 'd7_draft', DRAFT_DAYS = 14, SENT_KEY = 'd7_sent';
let openedAt = 0, human = 0, started = false, sending = false, seen = false, trigger = 'scroll';

/* After a lead is sent, offer a calendar slot straight away. Off until CONFIG.bookingUrl is set. */
const book = $('#formBook'), bookLink = $('#formBookLink');
const bookingOn = /^https:\/\/\S+$/.test(CONFIG.bookingUrl || '');
let bookStage = '';
if (bookingOn) {
  bookLink.href = CONFIG.bookingUrl;
  bookLink.addEventListener('click', () => track('booking_click', { stage: bookStage || '(none)' }));
}
function offerBooking(on, stage) {
  bookStage = stage || '';
  book.hidden = !(on && bookingOn);
  if (!book.hidden) { replay(book, 'is-new'); track('booking_offer', { stage: bookStage || '(none)' }); }
}

function say(text, kind) {
  msg.textContent = text;
  msg.className = 'form-msg ' + (kind || '');
  if (text) replay(msg, 'is-new');
}
/* the form is always on the page; "open" is the first time the visitor actually reaches it */
function formSeen() {
  if (seen) return;
  seen = true;
  openedAt = performance.now();
  track('lead_form_open', { trigger });
}
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { formSeen(); o.disconnect(); } }, { threshold: .25 }).observe(form);
} else formSeen();

function setPack(name) {
  packInput.value = name || '';   // the English name: it goes into the email and the analytics events
  if (packName && name) {
    const src = $$('[data-pack]').find(a => a.dataset.pack === name);
    const title = src && src.closest('.pkg') && $('h3', src.closest('.pkg'));
    packName.textContent = title ? title.textContent.trim() : name;   // shown in the page language
  }
  formPack.hidden = !name;
}
/* A pre-launch game has no store page yet, so the link is optional for that stage only. */
const linkLabel = $('label[for="ctLink"]'), linkText = linkLabel.textContent, linkHint = ctLink.placeholder;
const linkOptional = () => ctStage.value === 'Pre-launch';
function syncLink() {
  const opt = linkOptional();
  linkLabel.textContent = opt ? t('Game link (optional)') : linkText;
  ctLink.placeholder = opt ? t('Not in a store yet? Skip this.') : linkHint;
  ctLink.required = !opt;
  if (opt && !ctLink.value.trim()) { if (ctLink.hasAttribute('aria-invalid')) say(''); mark(ctLink, false); }
}
function mark(input, bad) {
  const f = input.closest('.field');
  if (f) {
    f.classList.toggle('bad', bad);
    if (bad) { f.classList.remove('good'); replay(f, 'is-nudge'); }
  }
  if (bad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
}
const emailOK = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const linkOK = v => /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(v);

/* draft autosave: kept on this device only, cleared once the form is sent */
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } } };
let draftT = 0;
function saveDraft() {
  const d = { email: ctEmail.value.trim(), game: ctLink.value.trim(), stage: ctStage.value, pack: packInput.value, ts: Date.now() };
  if (d.email || d.game || d.stage || d.pack) store.set(DRAFT_KEY, d); else store.del(DRAFT_KEY);
}
const queueDraft = () => { clearTimeout(draftT); draftT = setTimeout(saveDraft, 400); };
function clearDraft() { clearTimeout(draftT); store.del(DRAFT_KEY); if (draftNote) draftNote.hidden = true; }
(function restoreDraft() {
  const d = store.get(DRAFT_KEY);
  if (!d || !d.ts || Date.now() - d.ts > DRAFT_DAYS * 864e5) { if (d) store.del(DRAFT_KEY); return; }
  if (d.email) ctEmail.value = d.email;
  if (d.game) ctLink.value = d.game;
  if (d.stage) ctStage.value = d.stage;
  if (d.pack) setPack(d.pack);
  if (d.email || d.game) {
    if (draftNote) draftNote.hidden = false;
    trigger = 'draft_restored';
    track('lead_draft_restored', {});
  }
})();
if (variant && variant.stage && !ctStage.value) ctStage.value = variant.stage;
syncLink();
ctStage.addEventListener('change', syncLink);

/* every way into the form: a call to action, a stage link or a package link */
$$('[data-open-form]').forEach(a => a.addEventListener('click', () => { if (!seen) trigger = 'cta'; }));
$$('[data-stage]').forEach(a => a.addEventListener('click', () => { if (!seen) trigger = 'stage'; ctStage.value = a.dataset.stage; mark(ctStage, false); syncLink(); queueDraft(); }));
$$('[data-pack]').forEach(a => a.addEventListener('click', () => { if (!seen) trigger = 'package'; setPack(a.dataset.pack); queueDraft(); }));
$('#packClear').addEventListener('click', () => { setPack(''); queueDraft(); ctEmail.focus(); });
const draftClear = $('#draftClear');
if (draftClear) draftClear.addEventListener('click', () => { form.reset(); syncLink(); setPack(''); clearDraft(); say(''); $$('.field', form).forEach(f => f.classList.remove('good', 'bad')); ctEmail.focus(); });

form.addEventListener('input', e => { if (e.target.matches('input,select')) mark(e.target, false); queueDraft(); });
form.addEventListener('change', queueDraft);
form.addEventListener('focusin', e => { formSeen(); if (!started && e.target.matches('#ctEmail,#ctLink,#ctStage')) { started = true; track('lead_form_start', {}); } });
ctEmail.addEventListener('blur', () => { const v = ctEmail.value.trim(), f = ctEmail.closest('.field'); if (f) f.classList.toggle('good', !!v && emailOK(v)); });
ctLink.addEventListener('blur', () => { const v = ctLink.value.trim(), f = ctLink.closest('.field'); if (f) f.classList.toggle('good', !!v && linkOK(v)); });
/* quiet bot checks: real pointer or key activity inside the form, no puzzle for the visitor */
['pointerdown', 'keydown', 'touchstart'].forEach(type => form.addEventListener(type, e => { if (e.isTrusted) human++; }, { passive: true }));

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (sending) return;
  formSeen();
  const em = ctEmail.value.trim(), ln = ctLink.value.trim(), stage = ctStage.value, pack = packInput.value;
  offerBooking(false);
  const fail = (input, field, text) => { mark(input, true); say(text, 'err'); input.focus(); track('lead_form_error', { field }); };
  if (!emailOK(em)) return fail(ctEmail, 'email', t('Add your work email so a Growth Lead can reply.'));
  if (!ln && !linkOptional()) return fail(ctLink, 'game_link', t('Add a link to your game. Not in a store yet? Pick Pre-launch as the stage.'));
  if (ln && !linkOK(ln)) return fail(ctLink, 'game_link', t('Add a link to your game: App Store, Google Play or a test build.'));
  if (!stage) return fail(ctStage, 'stage', t('Pick the stage your game is in.'));

  const okText = t('Sent. A Growth Lead replies within 24 hours.');
  /* hard bot signals: hidden traps filled in, or a driven browser. Answer as if sent, deliver nothing. */
  const trap = (form.botcheck && form.botcheck.checked) || (form.d7_ref_code && form.d7_ref_code.value) || navigator.webdriver === true;
  if (trap) { track('lead_form_blocked', { reason: navigator.webdriver ? 'automation' : 'honeypot' }); say(okText, 'ok'); return; }
  /* soft signals: filled faster than a person can, or without touching the form. Ask for one more press. */
  if (performance.now() - openedAt < 2500 || human < 2) { track('lead_form_blocked', { reason: 'too_fast' }); say(t('That was quick. Give it a second and press send again.')); return; }
  const recent = (store.get(SENT_KEY) || []).filter(ts => Date.now() - ts < 36e5);
  if (recent.length >= 3) { say(t('We already have your message. A Growth Lead will reply within 24 hours.'), 'ok'); offerBooking(true, stage); return; }

  const btn = $('.ct-send', form);
  if (!/^[0-9a-f-]{36}$/i.test(CONFIG.web3formsKey)) { say(t('Sending is being connected right now. Please try again shortly.'), 'err'); track('lead_form_fail', { reason: 'not_configured' }); return; }
  sending = true; btn.disabled = true; btn.classList.add('busy'); say(t('Sending…'));
  const leadId = newId();
  track('lead_form_submit', { stage, package: pack || '(none)' });
  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(Object.assign({
        access_key: CONFIG.web3formsKey,
        subject: `New D7Tec lead · ${stage}${pack ? ' · ' + pack : ''}`,
        from_name: 'D7Tec website',
        email: em,
        game_link: ln || 'Not in a store yet',
        stage,
        package: pack || '—',
        lead_id: leadId,
        language: LANG,
        page: location.origin + location.pathname,
        botcheck: false
      }, getAttribution()))
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) throw new Error('send failed');
    say(okText, 'ok');
    offerBooking(true, stage);
    trackLead({ leadId, stage, pack, email: em });
    store.set(SENT_KEY, recent.concat(Date.now()));
    clearDraft(); form.reset(); syncLink(); setPack('');
    $$('.field', form).forEach(f => f.classList.remove('good', 'bad'));
  } catch (err) {
    say(t('That didn’t go through. Check your connection and try again.'), 'err');
    track('lead_form_fail', { reason: 'network' });
  } finally {
    sending = false; btn.disabled = false; btn.classList.remove('busy');
  }
});
