/* D7Tec · first time in view: drawings start and figures count up
   Shared by the home page and the campaign landing pages. Nothing is hidden beforehand, so without
   this script, or with motion off, every figure simply shows its final value. */
import { motionOff } from './a11y.js';

const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const root = document.documentElement;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initReveal() {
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
}
