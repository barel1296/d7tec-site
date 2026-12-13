/* ============ D7Tec · home page behaviour ============
   sticky local bar, pinned stage story and PPC headline variants.
   First-view drawings and count-ups live in reveal.js, the lead form in lead.js. */
import { track } from './site.js';
import { setVariant } from './analytics.js';
import { motionOff } from './a11y.js';
import { t } from './i18n.js';
import { initReveal } from './reveal.js';
import { initLeadForm } from './lead.js';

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

/* ---------- first-view drawings and count-ups, then the lead form ---------- */
initReveal();
initLeadForm({ stage: variant && variant.stage });
