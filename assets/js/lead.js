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

/* Throwaway inboxes: a reply sent there is never read, so the form asks for another address.
   Only services that exist to hand out temporary addresses are listed; aliases and free mail are not. */
const DISPOSABLE = new Set(('mailinator.com mailinator.net mailinator2.com mailinater.com notmailinator.com binkmail.com ' +
  'bobmail.info chammy.info devnullmail.com letthemeatspam.com reallymymail.com safetypost.de sendspamhere.com ' +
  'sogetthis.com spamherelots.com spamhereplease.com spamthisplease.com suremail.info thisisnotmyrealemail.com ' +
  'tradermail.info veryrealemail.com zippymail.info guerrillamail.com guerrillamail.net guerrillamail.org ' +
  'guerrillamail.biz guerrillamail.de guerrillamail.info guerrillamailblock.com sharklasers.com grr.la pokemail.net ' +
  'spam4.me 10minutemail.com 10minutemail.net 10minemail.com 20minutemail.com minuteinbox.com tempmail.com ' +
  'tempmail.net tempmail.dev tempmail.plus temp-mail.org temp-mail.io tempmailo.com tempmailaddress.com tempail.com ' +
  'tempr.email tempinbox.com tempemail.net tempemail.co tmpmail.org tmpmail.net mail-temp.com mailtemp.info ' +
  'mytemp.email yopmail.com yopmail.fr yopmail.net cool.fr.nf jetable.fr.nf courriel.fr.nf moncourrier.fr.nf ' +
  'monemail.fr.nf monmail.fr.nf nospam.ze.tc nomail.xl.cx mega.zik.dj speed.1s.fr trashmail.com trashmail.de ' +
  'trashmail.net trashmail.me trashmail.io trash-mail.com mytrashmail.com easytrashmail.com getnada.com nada.email ' +
  'maildrop.cc mailnesia.com mailcatch.com mintemail.com dispostable.com discard.email discardmail.com discardmail.de ' +
  'throwawaymail.com throwaway.email fakeinbox.com fakemailgenerator.com fakemail.net emailfake.com email-fake.com ' +
  'generator.email emailondeck.com mohmal.com moakt.com moakt.cc mailsac.com inboxkitten.com burnermail.io ' +
  'harakirimail.com incognitomail.com incognitomail.org anonbox.net anonymbox.com deadaddress.com dropmail.me ' +
  'filzmail.com getairmail.com jetable.org jetable.com kurzepost.de mailexpire.com mailforspam.com mailnull.com ' +
  'mailzilla.com meltmail.com spamavert.com spambog.com spambox.us spamfree24.org spaml.com spamspot.com spam.la ' +
  'armyspy.com cuvox.de dayrep.com einrot.com fleckens.hu gustr.com jourrapide.com rhyta.com superrito.com ' +
  'teleworm.us 1secmail.com 1secmail.net 1secmail.org emltmp.com mailpoof.com mail7.io').split(' '));
const emailDomain = v => v.slice(v.lastIndexOf('@') + 1).toLowerCase();
/* a listed domain or any subdomain of one */
export const isDisposable = v => emailDomain(v).split('.').some((_, i, parts) => i < parts.length - 1 && DISPOSABLE.has(parts.slice(i).join('.')));

/* Signs that a delivered lead should not count as a conversion. The lead is still emailed, marked
   for review; only the GA4 key event and the Google Ads conversion are held back, so a test or a
   repeat does not teach the campaign. Free mail is not a sign: plenty of small studios use it. */
const PLACEHOLDER_LOCAL = /^(test(ing|er)?\d*|asdf+|qwerty\w*|fake|spam|null|none|noemail|no-?reply|abc|a{3,}|x{3,}|123+)$/;
const PLACEHOLDER_DOMAIN = /^(example\.(com|org|net)|test\.com|localhost)$/;
const NOT_A_GAME = /^(d7tec\.com|example\.(com|org|net)|test\.com|localhost|google\.com)$/;
const linkHost = v => { try { return new URL(/^https?:\/\//i.test(v) ? v : 'https://' + v).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { return ''; } };
export function leadFlags(email, link, sentBefore) {
  const local = email.slice(0, email.lastIndexOf('@')).toLowerCase(), domain = emailDomain(email), flags = [];
  if (sentBefore) flags.push('repeat_device');
  if (PLACEHOLDER_LOCAL.test(local) || PLACEHOLDER_DOMAIN.test(domain)) flags.push('placeholder_email');
  if (domain === 'd7tec.com' || domain.endsWith('.d7tec.com')) flags.push('own_team');
  if (link && NOT_A_GAME.test(linkHost(link))) flags.push('link_not_a_game');
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) flags.push('test_host');
  return flags;
}
/* what was sent from this device is remembered as a short hash, never as the address itself */
export function fingerprint(email, link) {
  let where = '';
  try { const u = new URL(/^https?:\/\//i.test(link) ? link : 'https://' + link); where = link ? u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '') + u.search : ''; } catch (e) { where = link; }
  const s = (email + '|' + where).toLowerCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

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
    if (isDisposable(em)) return fail(ctEmail, 'email_disposable', t('That looks like a temporary inbox. Use your work email so a Growth Lead can reply.'));
    if (!ln && !linkOptional()) return fail(ctLink, 'game_link', t('Add a link to your game. Not in a store yet? Pick Pre-launch as the stage.'));
    if (ln && !linkOK(ln)) return fail(ctLink, 'game_link', t('Add a link to your game: App Store, Google Play or a test build.'));
    if (!stage) return fail(ctStage, 'stage', t('Pick the stage your game is in.'));

    const okText = t('Sent. A Growth Lead replies within 24 hours.');
    /* hard bot signals: hidden traps filled in, or a driven browser. Answer as if sent, deliver nothing. */
    const trap = (form.botcheck && form.botcheck.checked) || (form.d7_ref_code && form.d7_ref_code.value) || navigator.webdriver === true;
    if (trap) { track('lead_form_blocked', { reason: navigator.webdriver ? 'automation' : 'honeypot' }); say(okText, 'ok'); return; }
    /* soft signals: filled faster than a person can, or without touching the form. Ask for one more press. */
    if (performance.now() - openedAt < 2500 || human < 2) { track('lead_form_blocked', { reason: 'too_fast' }); say(t('That was quick. Give it a second and press send again.')); return; }
    /* what this device sent in the last day: [{ ts, fp }] (older installs stored bare timestamps) */
    const sent = (store.get(SENT_KEY) || []).map(x => (typeof x === 'number' ? { ts: x } : x)).filter(x => x && Date.now() - x.ts < 864e5);
    const fp = fingerprint(em, ln), already = t('We already have your message. A Growth Lead will reply within 24 hours.');
    /* the same email and game again: it is already in the inbox, so nothing is sent or counted twice */
    if (sent.some(x => x.fp === fp)) { track('lead_form_duplicate', { stage }); say(already, 'ok'); offerBooking(true, stage); return; }
    if (sent.filter(x => Date.now() - x.ts < 36e5).length >= 3) { say(already, 'ok'); offerBooking(true, stage); return; }
    const flags = leadFlags(em, ln, sent.length > 0);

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
        }, note ? { note } : null, flags.length ? { review: flags.join(', ') } : null, getAttribution()))
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) throw new Error('send failed');
      say(okText, 'ok');
      offerBooking(true, stage);
      /* the conversion: only for a lead with nothing against it (see leadFlags) */
      if (flags.length) track('lead_form_suspect', { reason: flags.join(','), stage });
      else trackLead({ leadId, stage, pack, email: em });
      store.set(SENT_KEY, sent.concat({ ts: Date.now(), fp }));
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
