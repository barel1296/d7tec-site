/* D7Tec · accessibility menu
   A small, keyboard-operable panel: larger text, high contrast, readable font, colour-blind safe
   palette, monochrome, stop motion, underline links. Preferences live in localStorage
   (strictly necessary) and are re-applied before first paint by boot.js. */
import { track } from './analytics.js';
import { t, th, page } from './i18n.js';

const KEY = 'd7_a11y';
const root = document.documentElement;
const TOGGLES = [
  ['contrast', t('High contrast'), t('Solid dark surfaces')],
  ['readable', t('Readable font'), t('Plain type, wider spacing')],
  ['cb', t('Colour-blind safe'), t('Blue and orange cues')],
  ['mono', t('Monochrome'), t('Greyscale page')],
  ['still', t('Stop motion'), t('No animation')],
  ['links', t('Underline links'), t('And a bolder focus ring')]
];
const TEXT_LABELS = [t('Standard'), t('Large'), t('Larger')];
const TEXT_KEYS = ['standard', 'large', 'larger'];   // analytics values stay in English

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let prefs = {};
try { prefs = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { prefs = {}; }

export const motionOff = () => root.classList.contains('a11y-still') || matchMedia('(prefers-reduced-motion: reduce)').matches;

function apply() {
  TOGGLES.forEach(([k]) => root.classList.toggle('a11y-' + k, !!prefs[k]));
  root.classList.toggle('a11y-text-1', prefs.text === 1);
  root.classList.toggle('a11y-text-2', prefs.text === 2);
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* storage blocked */ }
  document.dispatchEvent(new CustomEvent('d7:a11y', { detail: prefs }));
}

export function initA11y() {
  const fab = document.createElement('button');
  fab.className = 'ax-fab'; fab.type = 'button'; fab.id = 'axFab';
  fab.setAttribute('aria-label', t('Accessibility options'));
  fab.setAttribute('aria-expanded', 'false'); fab.setAttribute('aria-controls', 'axPanel');
  fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="4.4" r="2.2" fill="currentColor"/><path d="M4.5 8.2c2.4.8 4.9 1.2 7.5 1.2s5.1-.4 7.5-1.2M12 9.4v5.2m0 0-3.2 6.2M12 14.6l3.2 6.2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const panel = document.createElement('div');
  panel.className = 'ax-panel'; panel.id = 'axPanel'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-labelledby', 'axTitle');
  panel.innerHTML = `
    <div class="ax-head"><h2 id="axTitle">${th('Accessibility')}</h2><button class="ax-x" type="button" aria-label="${th('Close accessibility options')}">×</button></div>
    <div class="ax-grid">
      <button class="ax-opt" type="button" data-ax="text"><span>${th('Text size')}</span><small id="axText"></small></button>
      ${TOGGLES.map(([k, label, hint]) => `<button class="ax-opt" type="button" data-ax="${k}" aria-pressed="false"><span>${esc(label)}</span><small>${esc(hint)}</small></button>`).join('')}
    </div>
    <div class="ax-foot"><button class="ax-reset" type="button">${th('Reset')}</button><a href="${page('accessibility.html')}">${th('Accessibility statement')}</a></div>`;
  document.body.append(fab, panel);

  const textLabel = panel.querySelector('#axText');
  function paint() {
    panel.querySelectorAll('[data-ax]').forEach(b => { if (b.dataset.ax !== 'text') b.setAttribute('aria-pressed', String(!!prefs[b.dataset.ax])); });
    textLabel.textContent = TEXT_LABELS[prefs.text || 0];
  }
  function open(on) {
    panel.hidden = !on;
    fab.setAttribute('aria-expanded', String(on));
    if (on) { paint(); panel.querySelector('.ax-opt').focus(); track('a11y_menu_open', {}); } else fab.focus();
  }
  fab.addEventListener('click', () => open(panel.hidden));
  panel.querySelector('.ax-x').addEventListener('click', () => open(false));
  panel.querySelector('.ax-reset').addEventListener('click', () => { prefs = {}; apply(); paint(); track('a11y_change', { feature: 'reset', state: 'off' }); });
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-ax]'); if (!b) return;
    const k = b.dataset.ax;
    if (k === 'text') prefs.text = ((prefs.text || 0) + 1) % 3; else prefs[k] = !prefs[k];
    apply(); paint();
    track('a11y_change', { feature: k, state: k === 'text' ? TEXT_KEYS[prefs.text || 0] : (prefs[k] ? 'on' : 'off') });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) open(false); });
  document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target) && !fab.contains(e.target)) { panel.hidden = true; fab.setAttribute('aria-expanded', 'false'); } });

  // keep the button clear of the cookie banner while it is open
  const lift = () => { const cc = document.getElementById('cc'); const covered = cc && !cc.hidden && cc.getBoundingClientRect().left < 76; fab.style.bottom = covered ? (cc.offsetHeight + 28) + 'px' : ''; };
  new MutationObserver(lift).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', lift);
  lift();
}
