/* D7Tec · measurement
   One track() call feeds every tool. Google Consent Mode v2, advanced (see consent.js):
     always            → the Google tag (GA4 + Google Ads). Until the visitor opts in it runs denied:
                         no cookies, no identifiers, cookieless pings that Google models from
     analytics consent → GA4 with cookies + Microsoft Clarity (Clarity never loads before that)
     marketing consent → Google Ads cookies, the lead reference and enhanced conversions
   Firebase Analytics, when configured, has no denied mode here and still waits for analytics consent.
   The full event map lives in SETUP.md. Add ?debug_tracking=1 to any URL to log events to the console. */
import { CONFIG } from './config.js';
import { gtag, getConsent, onConsent, GPC } from './consent.js';

const DEBUG = /[?&]debug_tracking=1\b/.test(location.search);
const GA_COOKIE_SECONDS = 60 * 60 * 24 * 395; // 13 months
const queue = [];
let analyticsReady = false, analyticsStarting = false, adsStarted = false, clarityStarted = false, gtagLib = false;
let lpVariant = '';
const FIREBASE = CONFIG.firebase && CONFIG.firebase.measurementId ? CONFIG.firebase : null;

/* ---------- campaign attribution: read from the landing URL, attached to every lead ----------
   Held in memory only. It is written to browser storage (so it survives navigation and return
   visits) only after the visitor has opted in to analytics or marketing. */
const ATTR_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'ttclid', 'msclkid', 'li_fat_id'];
const ATTR_SESSION = 'd7_attr', ATTR_LOCAL = 'd7_attr_first', ATTR_DAYS = 90;
function readJSON(store, key) { try { return JSON.parse(store.getItem(key) || 'null'); } catch (e) { return null; } }
function writeJSON(store, key, val) { try { store.setItem(key, JSON.stringify(val)); } catch (e) { /* storage blocked */ } }
function captureAttribution() {
  const q = new URLSearchParams(location.search), found = {};
  ATTR_KEYS.forEach(k => { const v = q.get(k); if (v) found[k] = v.slice(0, 200); });
  const stored = readJSON(sessionStorage, ATTR_SESSION);
  if (stored && !Object.keys(found).length) return stored;
  let ref = '(direct)';
  try { if (document.referrer) { const h = new URL(document.referrer).hostname; if (h !== location.hostname) ref = h; } } catch (e) { /* keep direct */ }
  return Object.assign({}, found, { landing_page: location.pathname, referrer: ref, ts: Date.now() });
}
const attribution = captureAttribution();
export function getAttribution() {
  const first = readJSON(localStorage, ATTR_LOCAL);
  const out = Object.assign({}, attribution);
  delete out.ts;
  if (first && first.ts && Date.now() - first.ts < ATTR_DAYS * 864e5) {
    if (first.utm_source && first.utm_source !== out.utm_source) out.first_touch_source = first.utm_source;
    if (first.utm_campaign && first.utm_campaign !== out.utm_campaign) out.first_touch_campaign = first.utm_campaign;
  }
  return out;
}
function persistAttribution() {
  writeJSON(sessionStorage, ATTR_SESSION, attribution);
  const first = readJSON(localStorage, ATTR_LOCAL);
  if (!first || Date.now() - first.ts > ATTR_DAYS * 864e5) writeJSON(localStorage, ATTR_LOCAL, attribution);
}
function forgetAttribution() { try { sessionStorage.removeItem(ATTR_SESSION); localStorage.removeItem(ATTR_LOCAL); } catch (e) { /* storage blocked */ } }
export function setVariant(v) { lpVariant = v || ''; }

/* ---------- loaders ---------- */
function loadScript(src) {
  const s = document.createElement('script');
  s.async = true; s.src = src;
  document.head.appendChild(s);
  window.__d7TagsLoaded = true;
}
function ensureGtagLib(id) {
  if (gtagLib) return;
  gtagLib = true;
  gtag('js', new Date());
  loadScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id));
}
function configGA(id) {
  ensureGtagLib(id);
  gtag('config', id, { cookie_expires: GA_COOKIE_SECONDS, cookie_flags: 'SameSite=Lax;Secure' });
}
async function startFirebase(cfg) {
  const base = `https://www.gstatic.com/firebasejs/${CONFIG.firebaseSdk}/`;
  const [{ initializeApp }, { initializeAnalytics, isSupported }] = await Promise.all([
    import(base + 'firebase-app.js'), import(base + 'firebase-analytics.js')
  ]);
  if (!(await isSupported())) return false;
  window.__d7TagsLoaded = true;
  initializeAnalytics(initializeApp(cfg), { config: { cookie_expires: GA_COOKIE_SECONDS, cookie_flags: 'SameSite=Lax;Secure' } });
  return true;
}
async function startAnalytics() {
  if (analyticsReady || analyticsStarting) return;
  analyticsStarting = true;
  const fb = FIREBASE;
  let any = false;
  if (fb) {
    const ok = await startFirebase(fb).catch(() => false);
    if (!ok) configGA(fb.measurementId);
    any = true;
    if (CONFIG.ga4Id && CONFIG.ga4Id !== fb.measurementId) configGA(CONFIG.ga4Id);
  } else if (CONFIG.ga4Id) { configGA(CONFIG.ga4Id); any = true; }
  analyticsReady = any;
  analyticsStarting = false;
  if (any) while (queue.length) send(...queue.shift());
}
function startClarity() {
  if (clarityStarted || !CONFIG.clarityId) return;
  clarityStarted = true;
  window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
  loadScript('https://www.clarity.ms/tag/' + encodeURIComponent(CONFIG.clarityId));
  window.clarity('consentv2', { ad_Storage: getConsent().marketing ? 'granted' : 'denied', analytics_Storage: 'granted' });
}
function startAds() {
  if (adsStarted || !CONFIG.googleAds.id) return;
  adsStarted = true;
  ensureGtagLib(CONFIG.googleAds.id);
  gtag('config', CONFIG.googleAds.id);
}

/* ---------- the one tracking call ---------- */
function send(name, params) {
  gtag('event', name, params);
  if (clarityStarted && window.clarity) window.clarity('event', name);
}
export function track(name, params) {
  const p = Object.assign({}, params);
  if (lpVariant) p.lp_variant = lpVariant;
  document.dispatchEvent(new CustomEvent('d7:track', { detail: { name, params: p } }));
  if (DEBUG) console.info('[track]', name, p);
  // The Google tag applies the consent state itself: denied hits go out as cookieless pings.
  if (analyticsReady && (!FIREBASE || getConsent().analytics)) send(name, p);
  else if (queue.length < 60) queue.push([name, p]);   // held until the tag is ready (Firebase: until opt-in)
}

/* a lead: the conversion. GA4 key event + Google Ads conversion (with enhanced conversions when allowed) */
export function trackLead({ leadId, stage, pack, email }) {
  const ads = CONFIG.googleAds, c = getConsent();
  const base = { form_id: 'contact', stage: stage || '(none)', package: pack || '(none)' };
  if (c.analytics) base.lead_id = leadId;   // the reference that ties the hit to the lead email: opt-in only
  if (ads.leadValue) { base.value = ads.leadValue; base.currency = ads.currency; }
  track('generate_lead', base);
  if (adsStarted && ads.leadLabel) {
    const conv = { send_to: `${ads.id}/${ads.leadLabel}` };
    if (c.marketing) {
      conv.transaction_id = leadId;
      if (email) gtag('set', 'user_data', { email });   // hashed by the Google tag; marketing consent only
    }
    if (ads.leadValue) { conv.value = ads.leadValue; conv.currency = ads.currency; }
    gtag('event', 'conversion', conv);   // without marketing consent: a cookieless ping, modelled by Google
    if (DEBUG) console.info('[track] google ads conversion', conv);
  }
}

/* ---------- automatic interaction tracking ---------- */
const text = el => (el.textContent || '').replace(/\s+/g, ' ').replace(/→/g, '').trim().slice(0, 80);
const where = el => { const s = el.closest('section[id],header,footer'); return s ? (s.id || s.tagName.toLowerCase()) : 'page'; };
function initAutoTracking() {
  document.addEventListener('click', e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    let el;
    if ((el = t.closest('.topnav a,.menu a,.lb-links a'))) return track('nav_click', { link_text: text(el), link_target: el.getAttribute('href') });
    if ((el = t.closest('[data-stage]'))) return track('stage_select', { stage: el.dataset.stage, cta_location: where(el) });
    if ((el = t.closest('[data-pack]'))) return track('package_select', { package: el.dataset.pack, cta_location: where(el) });
    if ((el = t.closest('.tc-how'))) return track('case_study_click', { cta_location: where(el) });
    if ((el = t.closest('a.pill,.cta .link,.logo'))) return track('cta_click', { cta_text: text(el) || 'logo', cta_location: where(el), cta_target: el.getAttribute('href') || el.id || '' });
    if ((el = t.closest('.foot a,.page-foot a'))) return track('footer_click', { link_text: text(el) });
  }, true);

  const secs = Array.from(document.querySelectorAll('main section[id]'));
  if (secs.length && 'IntersectionObserver' in window) {
    const seen = new Set();
    const io = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting || seen.has(en.target.id)) return;
      seen.add(en.target.id); io.unobserve(en.target);
      track('section_view', { section_id: en.target.id, section_index: secs.indexOf(en.target) + 1 });
    }), { rootMargin: '-45% 0px -45% 0px' }   /* a section counts once it crosses the middle of the screen, however tall it is */);
    secs.forEach(s => io.observe(s));
  }

  const marks = [25, 50, 75], hit = new Set();   // 90% is GA4's own enhanced-measurement "scroll" event
  let raf = 0;
  addEventListener('scroll', () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const max = document.documentElement.scrollHeight - innerHeight;
      if (max <= 0) return;
      const pct = scrollY / max * 100;
      marks.forEach(m => { if (pct >= m && !hit.has(m)) { hit.add(m); track('scroll_depth', { percent: m }); } });
    });
  }, { passive: true });
}

export function initAnalytics() {
  // Advanced consent mode: the Google tag starts now and stays denied until a choice says otherwise.
  if (!FIREBASE) startAnalytics();
  if (!GPC) startAds();   // a Global Privacy Control signal keeps the Ads tag out unless marketing is switched on
  onConsent(c => {
    if (c.analytics) { startAnalytics(); startClarity(); }
    if (c.marketing) startAds();
    if (c.analytics || c.marketing) persistAttribution(); else forgetAttribution();
    if (clarityStarted && window.clarity) window.clarity('consentv2', { ad_Storage: c.marketing ? 'granted' : 'denied', analytics_Storage: c.analytics ? 'granted' : 'denied' });
  });
  initAutoTracking();
}
