/* ============ D7Tec · campaign landing pages (/lp/<name>/) ============
   One sticky bar with a single call to action, first-view drawings and the lead form.
   Every event carries lp_variant = "lp_<name>", so the pages can be compared in the reports. */
import './site.js';
import { setVariant } from './analytics.js';
import { initReveal } from './reveal.js';
import { initLeadForm } from './lead.js';

const root = document.documentElement;
root.classList.remove('pv');   // boot.js holds the headline back on ?focus= URLs; these pages have no variants

const name = document.body.dataset.lp || '';
if (name) setVariant('lp_' + name);

/* the bar takes the tone of the chapter under it */
const bar = document.querySelector('.localbar');
const toned = Array.from(document.querySelectorAll('main [data-tone], footer[data-tone]'));
function setTone() {
  const mid = bar.offsetHeight / 2;
  let tone = toned.length ? toned[0].getAttribute('data-tone') : 'light';   // at the very top the bar sits above the first chapter
  toned.forEach(s => {
    const r = s.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) tone = s.getAttribute('data-tone');
  });
  if (bar.getAttribute('data-tone') !== tone) bar.setAttribute('data-tone', tone);
}
addEventListener('scroll', setTone, { passive: true });
addEventListener('resize', setTone);
setTone();

initReveal();
initLeadForm();
