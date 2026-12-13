/* D7Tec · cookie consent (Google Consent Mode v2, "advanced" implementation)
   - Everything non-essential is denied by default. The Google tag loads on every visit (see
     analytics.js) and, until the visitor opts in, runs denied: no cookies, no identifiers,
     cookieless pings only, which Google uses for modelled reporting. Clarity loads only after
     an opt-in. Reject is as easy as accept, choices are granular, nothing is pre-ticked, and
     the choice can be changed at any time from the footer.
   - The decision is kept in localStorage (strictly necessary) and re-asked after
     CONFIG.consent.maxAgeDays or when CONFIG.consent.version changes. */
import { CONFIG } from './config.js';
import { t, th, page } from './i18n.js';

const KEY = 'd7_consent';
const listeners = new Set();
export const GPC = navigator.globalPrivacyControl === true;

window.dataLayer = window.dataLayer || [];
export function gtag() { window.dataLayer.push(arguments); }
if (typeof window.gtag !== 'function') window.gtag = gtag;

gtag('consent', 'default', {
  ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  analytics_storage: 'denied', functionality_storage: 'granted', security_storage: 'granted'
});
gtag('set', 'ads_data_redaction', true);

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!s || s.v !== CONFIG.consent.version) return null;
    if (Date.now() - s.ts > CONFIG.consent.maxAgeDays * 864e5) return null;
    return s;
  } catch (e) { return null; }
}
let state = read();
/* A stored choice is applied before any tag is configured, so the first hit already carries it */
if (state) pushUpdate();

export function getConsent() {
  return { decided: !!state, analytics: !!(state && state.analytics), marketing: !!(state && state.marketing) };
}
export function onConsent(fn) { listeners.add(fn); if (state) fn(getConsent(), { initial: true }); }

function pushUpdate() {
  const c = getConsent();
  gtag('consent', 'update', {
    analytics_storage: c.analytics ? 'granted' : 'denied',
    ad_storage: c.marketing ? 'granted' : 'denied',
    ad_user_data: c.marketing ? 'granted' : 'denied',
    ad_personalization: c.marketing ? 'granted' : 'denied'
  });
}

/* remove non-essential cookies when consent is withdrawn */
function clearCookies(which) {
  const pats = [];
  if (which.analytics) pats.push(/^_ga/, /^_gid$/, /^_gat/, /^_clck$/, /^_clsk$/, /^CLID$/, /^_cltk$/);
  if (which.marketing) pats.push(/^_gcl_/, /^_gac_/);
  const host = location.hostname, parts = host.split('.');
  const domains = ['', host, '.' + host];
  if (parts.length > 2) domains.push('.' + parts.slice(-2).join('.'));
  document.cookie.split(';').forEach(c => {
    const name = c.split('=')[0].trim();
    if (!name || !pats.some(p => p.test(name))) return;
    domains.forEach(d => { document.cookie = `${name}=; Max-Age=0; path=/${d ? '; domain=' + d : ''}`; });
  });
}

function save(choice, method) {
  const prev = getConsent();
  state = { v: CONFIG.consent.version, ts: Date.now(), analytics: !!choice.analytics, marketing: !!choice.marketing, method };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: applies for this page only */ }
  pushUpdate();
  const now = getConsent();
  const withdrew = { analytics: prev.analytics && !now.analytics, marketing: prev.marketing && !now.marketing };
  if (withdrew.analytics || withdrew.marketing) clearCookies(withdrew);
  listeners.forEach(fn => fn(now, { initial: false, withdrew }));
  hide();
  // scripts that were already running cannot be unloaded: start clean
  if ((withdrew.analytics || withdrew.marketing) && window.__d7TagsLoaded) location.reload();
}

/* ---------- banner ---------- */
let el, opts, btnCustom, btnSave, inA, inM, lastFocus;
function build() {
  el = document.createElement('section');
  el.className = 'cc'; el.id = 'cc'; el.hidden = true;
  el.setAttribute('role', 'region'); el.setAttribute('aria-label', t('Cookie consent'));
  el.innerHTML = `
    <h2 class="cc-title" id="ccTitle">${th('Cookies: your call')}</h2>
    <p class="cc-text">${th('We only need a little storage to run this site. With your OK we also use analytics (Google Analytics, Microsoft Clarity heatmaps) and marketing cookies (Google Ads) to measure and improve it. Without it no optional cookies are set, and Google only receives cookieless signals with no identifiers.')} <a href="${page('cookies.html')}">${th('Cookie policy')}</a> · <a href="${page('privacy.html')}">${th('Privacy policy')}</a></p>
    <p class="cc-gpc" id="ccGpc" hidden>${th('Your browser sends a Global Privacy Control signal, so marketing cookies stay off unless you switch them on under Customize.')}</p>
    <div class="cc-opts" id="ccOpts" hidden>
      <label class="cc-opt"><b>${th('Strictly necessary')}</b><small>${th('Remembers this choice, your form draft and accessibility settings. Always on.')}</small><input type="checkbox" role="switch" checked disabled aria-label="${th('Strictly necessary, always on')}"></label>
      <label class="cc-opt"><b>${th('Analytics')}</b><small>${th('Google Analytics and Microsoft Clarity heatmaps: how the site is used.')}</small><input type="checkbox" role="switch" id="ccA" aria-label="${th('Analytics cookies')}"></label>
      <label class="cc-opt"><b>${th('Marketing')}</b><small>${th('Google Ads: measures which ads lead to enquiries.')}</small><input type="checkbox" role="switch" id="ccM" aria-label="${th('Marketing cookies')}"></label>
    </div>
    <div class="cc-actions">
      <button class="cc-btn" type="button" data-cc="reject">${th('Reject all')}</button>
      <button class="cc-btn" type="button" data-cc="accept">${th('Accept all')}</button>
      <button class="cc-btn cc-btn--ghost" type="button" data-cc="custom" aria-expanded="false" aria-controls="ccOpts">${th('Customize')}</button>
      <button class="cc-btn cc-btn--ghost" type="button" data-cc="save" hidden>${th('Save my choices')}</button>
    </div>`;
  document.body.prepend(el);
  opts = el.querySelector('#ccOpts'); inA = el.querySelector('#ccA'); inM = el.querySelector('#ccM');
  btnCustom = el.querySelector('[data-cc="custom"]'); btnSave = el.querySelector('[data-cc="save"]');
  el.querySelector('#ccGpc').hidden = !GPC;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-cc]'); if (!b) return;
    const k = b.dataset.cc;
    if (k === 'reject') save({ analytics: false, marketing: false }, 'reject_all');
    else if (k === 'accept') save({ analytics: true, marketing: !GPC }, 'accept_all');
    else if (k === 'custom') expand(true);
    else if (k === 'save') save({ analytics: inA.checked, marketing: inM.checked }, 'custom');
  });
  el.addEventListener('keydown', e => { if (e.key === 'Escape' && state) hide(); });
}
function expand(on) {
  opts.hidden = !on; btnSave.hidden = !on; btnCustom.hidden = on;
  btnCustom.setAttribute('aria-expanded', String(on));
  if (on) inA.focus();
}
function show(custom) {
  if (!el) build();
  const c = getConsent();
  inA.checked = c.analytics; inM.checked = c.marketing;
  expand(!!custom);
  el.hidden = false;
  document.body.classList.add('cc-open');
  requestAnimationFrame(() => document.documentElement.style.setProperty('--cc-h', el.offsetHeight + 'px'));
}
function hide() {
  if (!el) return;
  el.hidden = true;
  document.body.classList.remove('cc-open');
  document.documentElement.style.removeProperty('--cc-h');
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  lastFocus = null;
}
export function openConsent(from) { lastFocus = from || document.activeElement; show(true); }

export function initConsent() {
  if (!state) show(false);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-cc-open]');
    if (b) { e.preventDefault(); openConsent(b); }
  });
}
