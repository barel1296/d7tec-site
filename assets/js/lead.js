/* D7Tec · lead form: validation, draft autosave, quiet bot checks, email delivery, conversion
   Shared by the home page and the campaign landing pages. The form markup lives in index.html and
   tools/build_lp.py copies it into every landing page, so the ids below are the same everywhere. */
import { CONFIG } from './config.js';
import { track } from './site.js';
import { trackLead, getAttribution } from './analytics.js';
import { t, LANG } from './i18n.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
/* replay a one-shot CSS animation that hangs on a class */
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

/* presetStage: a stage to select when the visitor has not picked one (PPC headline variants) */
export function initLeadForm({ stage: presetStage = '' } = {}) {
  if (!$('#ctForm')) return;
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
  if (presetStage && !ctStage.value) ctStage.value = presetStage;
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
    /* a landing page may add a hidden "note" field: something the visitor chose to send along (lpx.js) */
    const note = form.elements.note ? form.elements.note.value.trim().slice(0, 300) : '';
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
        }, note ? { note } : null, getAttribution()))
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
}
