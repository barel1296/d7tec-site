/* D7Tec · shared entry for every page: consent, measurement, accessibility menu, language switcher */
import { initConsent } from './consent.js';
import { initAnalytics, track } from './analytics.js';
import { initA11y } from './a11y.js';
import { LANG } from './i18n.js';

initAnalytics();   // registers for consent first, so tools start as soon as a stored choice is read
initConsent();
initA11y();

/* language switcher: closes on outside click or Escape, and the choice is measured */
const lang = document.querySelector('details.lang');
if (lang) {
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('details.lang a[hreflang]');
    if (a) track('language_switch', { language: a.getAttribute('hreflang'), from_language: LANG });
    else if (lang.open && !lang.contains(e.target)) lang.open = false;
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && lang.open) { lang.open = false; lang.querySelector('summary').focus(); } });
}

export { track };
