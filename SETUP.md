# D7Tec site: setup and tracking map

Static site, no build step. Everything that needs an account is switched on by pasting a public
identifier into `assets/js/config.js`. While a value is empty, that tool does nothing.

## 1. Values to fill in

| Value in `assets/js/config.js` | Where it comes from | What it switches on |
|---|---|---|
| `web3formsKey` | web3forms.com → enter the inbox that should receive leads → the key arrives by email | Emails every lead to that inbox (free tier: 250 a month) |
| `bookingUrl` | Your booking page (Cal.com, Calendly or Google Calendar appointment schedule) → copy the public link (`https://…`). Set to `https://cal.com/d7tec/intro`: a free Cal.com account under the Pop Media Google sign-in, username `d7tec`, event "D7Tec intro call" (30 minutes, Cal Video, Mon–Fri 9:00–17:00 Asia/Jerusalem). No calendar is connected yet, so Cal.com does not see existing meetings; connect one under Settings → Calendars | A "Book a call" button under the form right after a lead is sent |
| `ga4Id` | Google Analytics → Admin → Data streams → Web → Measurement ID (`G-…`) | Google Analytics 4 |
| `firebase` | Firebase console → Project settings → Your apps → Web app → config object | Firebase Analytics (then leave `ga4Id` empty, or set it to the same `measurementId`). Off today: the Google tag does the measuring. If it is ever switched on, add Firebase back to the cookie banner, `privacy.html`, `cookies.html` and the translations |
| `googleAds.id`, `googleAds.leadLabel` | Google Ads → Goals → Conversions → new "Submit lead form" action → "Use Google tag" → `AW-…/label` | Google Ads lead conversion with enhanced conversions |
| `clarityId` | clarity.microsoft.com → new project → Settings → Setup → project ID | Heatmaps and session recordings |

Also one line in `index.html` `<head>`: the Search Console verification tag (see section 6).

None of these are secrets. Real secrets (service-account JSON, private API keys, passwords) must
never be committed to this repository: a static site has nowhere to hide them.

## 2. Cookie consent

- Google Consent Mode v2, advanced implementation: everything optional is `denied` by default and
  the Google tag (GA4 and Google Ads) loads on every visit. While denied it sets and reads no
  cookies and sends cookieless pings (`gcs=G100`), which Google uses for conversion and behavioural
  modelling. `ads_data_redaction` stays on, so ad click ids are stripped from those pings.
- Still opt-in only: Microsoft Clarity and Firebase (analytics consent), and the identifiers on a
  lead: `lead_id` on `generate_lead` (analytics consent), `transaction_id` and the hashed email for
  enhanced conversions (marketing consent). Attribution is kept in memory for the lead email and
  written to storage only with analytics consent.
- A stored choice is pushed as a `consent update` before any tag is configured, so a returning
  visitor's first hit already carries it.
- Banner: Reject all / Accept all / Customize (Analytics, Marketing), equal weight, nothing pre-ticked.
- Choice stored in `localStorage` as `d7_consent`, re-asked after 180 days or when
  `CONFIG.consent.version` is bumped. Bump it whenever a tool or purpose is added.
- "Cookie settings" in the footer reopens it. Withdrawing consent deletes the first-party cookies and reloads.
- Global Privacy Control: marketing stays off and the Google Ads tag is not loaded at all unless
  marketing is switched on by hand.
- The pre-consent behaviour is described to visitors in `privacy.html` ("Before you choose, or if
  you say no") and `cookies.html`. Have that wording, and the legitimate-interest basis it states,
  confirmed by whoever handles privacy before relying on it.
- `cookies.html` lists every cookie. Keep that table in step with `config.js`.

## 3. Event map (the Google tag)

All events go through `track()` in `assets/js/analytics.js` → `gtag('event', …)` → GA4 / Firebase,
and the event name is mirrored to Clarity. Add `?debug_tracking=1` to the URL to log each event to the console.

| Event | Fires when | Parameters |
|---|---|---|
| `page_view` | Page load (automatic) | standard |
| `section_view` | A section crosses the middle of the screen, once per page view | `section_id`, `section_index` |
| `scroll_depth` | 25 / 50 / 75% scrolled (90% is GA4's own `scroll`) | `percent` |
| `nav_click` | Top bar, phone menu or chapter bar link | `link_text`, `link_target` |
| `cta_click` | Any button-style link or the logo | `cta_text`, `cta_location`, `cta_target` |
| `stage_tab` | A stage tab (Pre-launch, Soft launch, Scale, Live ops) is chosen | `stage` |
| `stage_select` | "I'm in soft launch" and the other stage links | `stage`, `cta_location` |
| `package_select` | Any package button | `package`, `cta_location` |
| `case_study_click` | "See exactly how we did it" under the results | `cta_location` |
| `footer_click` | Footer link | `link_text` |
| `lead_form_open` | The form is first reached: scrolled into view, or opened from a button | `trigger` (`scroll`, `cta`, `stage`, `package`, `draft_restored`) |
| `lead_form_start` | First focus in a field | none |
| `lead_form_error` | Validation stops a send | `field` (`email_disposable`: a throwaway inbox was entered) |
| `lead_form_blocked` | A bot check stops a send | `reason` |
| `lead_form_submit` | A valid form starts sending | `stage`, `package` |
| **`generate_lead`** | Web3Forms confirms delivery of a lead with nothing against it | `lead_id`, `form_id`, `stage`, `package`, `value`, `currency` |
| `lead_form_suspect` | Web3Forms confirms delivery, but the lead is held back from conversions | `reason`, `stage` |
| `lead_form_duplicate` | The same email and game were already sent from this device in the last 24 hours; nothing is sent | `stage` |
| `lead_form_fail` | Delivery failed | `reason` |
| `lead_draft_restored` | A saved draft was put back | none |
| `a11y_menu_open`, `a11y_change` | Accessibility menu | `feature`, `state` |

Every event also carries `lp_variant` when a `?focus=` headline variant is active or the visit is on a
campaign landing page under `/lp/` (section 5).

After the first data arrives, in GA4:

1. Admin → Events → mark **`generate_lead`** as a key event. Done on 2026-12-09; key-event counts start
   from that day.
2. Admin → Custom definitions → event-scoped dimensions. Registered on 2026-12-09 in the "D7Tec Website" property:
   `stage`, `package`, `cta_location`, `cta_text`, `section_id`, `percent`, `field`, `reason`, `trigger`,
   `lp_variant`, `link_text`, `feature`. A dimension only holds data from the day it was registered, so
   register any new event parameter here before a report needs it.
3. Admin → Data streams → Enhanced measurement: leave "Form interactions" off (the form is tracked above).
4. Link GA4 to Google Ads (Admin → Product links). Done on 2026-12-09: the property is linked to the
   Google Ads account "Pop Media mcc" (255-281-6796), the one that holds the website "Lead form"
   conversion, with personalized advertising and auto-tagging on. Ads cost and click data reach GA4 up to
   a day after the link, and only once campaigns run.
5. Link GA4 to Search Console (Admin → Product links). Not done yet.

Dashboard: "D7Tec Website Dashboard" in Data Studio (formerly Looker Studio), owned by the Pop Media
Google account and private until shared from its Share button:
<https://datastudio.google.com/reporting/0cfcdee8-4a52-4b97-8836-8a169548a344>. Seven pages, all on the
GA4 property. The report's default date range is the last 28 days including today (File → Report
settings), so a campaign shows on the day it starts:

- Overview: users, sessions, views, key events, source, country, device, language.
- Lead funnel: form opens to confirmed leads, errors by field, blocked or failed sends, open trigger.
- Engagement: CTA clicks, sections seen, scroll depth, stage and package choices.
- Booking: `booking_offer` and `booking_click` by stage.
- Acquisition: source / medium and campaign, landing page, channel group, each with sessions and key
  events. Google Ads traffic shows as `google / cpc`.
- Heatmaps: day of week by hour, page path and page section as heatmap tables, plus a link to the Clarity
  heatmaps. Click and scroll heatmaps and recordings cannot be pulled into Data Studio; they stay in the
  Clarity dashboard (project `zpt34dryeq`).
- Google Ads: impressions, clicks, cost and cost per click by campaign, ad group and keyword, next to
  sessions and key events. These come through the GA4 link, so there is no separate Google Ads data
  source. GA4 only returns the Ads metrics together with a "Session Google Ads ..." dimension, which is
  why this page has tables and no scorecards.

Each event table filters on the event name, so a new event needs its own table or a wider filter.

Conversion after a form is sent: `generate_lead` (GA4) plus a Google Ads `conversion` event with
`transaction_id = lead_id` (deduplication) and the hashed email for enhanced conversions. The Ads
event fires on every sent lead that counts (see below); without marketing consent it goes out as a cookieless ping with no
`transaction_id` and no email, which Google can only use for modelling. The same `lead_id` is in the lead email, so offline
conversions (qualified lead, signed client) can be imported later against it.

**Lead quality checks (`assets/js/lead.js`).** All of them run in the browser, so they stop mistakes
and casual junk, not a determined sender.
- A throwaway inbox (the `DISPOSABLE` list) is refused with a message asking for a work email. Free
  mail such as Gmail is accepted.
- The same email and game from the same device within 24 hours is answered with "we already have
  your message" and is not sent again. Three sends an hour per device is still the ceiling.
- A delivered lead with a sign against it is emailed with a `review` line naming the sign, and fires
  `lead_form_suspect` instead of `generate_lead` and the Google Ads conversion. The signs:
  `repeat_device` (this device already sent a lead in the last 24 hours), `placeholder_email`
  (`test@…`, `…@example.com`), `own_team` (a d7tec.com address), `link_not_a_game` (the link is this
  site or a placeholder) and `test_host` (the page runs on localhost).
- Not in place: a CAPTCHA. Cloudflare Turnstile only helps when the token is checked on a server.
  Web3Forms lists that check under its Pro features, and it needs the Turnstile hosts added to the
  Content-Security-Policy of every page.

## 4. Lead form

- Delivery: Web3Forms → email. Each email includes the stage, package, `lead_id`, landing page,
  referrer and any `utm_*` / click id the visitor arrived with.
- Draft autosave: fields are saved to `localStorage` (`d7_draft`) 0.4 s after typing stops, restored
  on the next visit for 14 days, cleared on send.
- Bot blocking without a CAPTCHA: two hidden trap fields, a minimum fill time of 2.5 s, a
  requirement for real pointer or key activity in the form, automated-browser detection, and a
  limit of three sends an hour per device. Web3Forms adds its own server-side spam filter.

## 5. PPC

**Message match.** `?focus=` swaps the hero copy so the landing page repeats the ad group's promise.
Only these keys work; anything else shows the default page.

| Final URL | Hero headline |
|---|---|
| `https://www.d7tec.com/?focus=ua` | Mobile game user acquisition that scales. |
| `https://www.d7tec.com/?focus=creative` | Mobile game ad creatives that win. |
| `https://www.d7tec.com/?focus=aso` | ASO for mobile games. |
| `https://www.d7tec.com/?focus=softlaunch` | Soft launch your mobile game. |
| `https://www.d7tec.com/?focus=launch` | Launch your mobile game. |

**Campaign landing pages.** Five standalone pages under `/lp/`, one for each promise in the Demand Gen
ad copy (the ad rotates five headlines). Each page has one call to action, the lead form, and no site
navigation. They are English only, carry `noindex` and are not in the sitemap. Every event from a page
carries `lp_variant = lp_<name>`, so the pages can be compared in GA4 by page path or by `lp_variant`.

| Final URL | Ad headline it answers | First screen |
|---|---|---|
| `https://www.d7tec.com/lp/scale/` | We Scale Mobile Games | The UA control room on a phone |
| `https://www.d7tec.com/lp/results/` | $420M+ Ad Spend, 90+ Games Scaled | The three case studies |
| `https://www.d7tec.com/lp/soft-launch/` | From Soft Launch to Profitable Scale | The four stages; a stage link selects that stage in the form |
| `https://www.d7tec.com/lp/ownership/` | Your Accounts & Data. No Media Markup | The ownership table and the squad |
| `https://www.d7tec.com/lp/growth-lead/` | Talk to a Mobile Game Growth Lead | The lead form itself |

The body of each page is `tools/lp/<name>.html`. `python3 tools/build.py` (or `python3 tools/build_lp.py`
on its own) writes `lp/<name>/index.html`; do not edit those by hand. The Content-Security-Policy, the
lead form, the footer and the blocks a page pulls in with `{{home:...}}` tokens are copied from
`index.html`, so rebuild after any change to the home page. The form logic is `assets/js/lead.js`,
shared with the home page. To add a page, add a file to `tools/lp/` and rebuild.

**Second set: five pages with their own look.** These five answer the same ad promises with a
different design each and one extra way into the form. They are built by the same script from a
source file that sets `"kit": "x"`, and they load `assets/css/lpx/kit.css` (bar, form, footer),
`assets/css/lpx/<name>.css` (the page's own look) and `assets/js/lpx.js` instead of the home page styles.

| Final URL | Ad headline it answers | The page, and its way into the form |
|---|---|---|
| `https://www.d7tec.com/lp/letter/` | Talk to a Mobile Game Growth Lead | A letter from the Growth Leads; the form is the reader's reply, a sentence with three blanks |
| `https://www.d7tec.com/lp/math/` | From Soft Launch to Profitable Scale | Three sliders (spend, CPI, D30 ROAS) and a receipt; the numbers are sent with the lead as `note` |
| `https://www.d7tec.com/lp/levels/` | From Soft Launch to Profitable Scale | The four stages as a level select; tapping a level is step one of a three-step form |
| `https://www.d7tec.com/lp/proof/` | $420M+ Ad Spend, 90+ Games Scaled | One case study at a time at poster size, then how it was measured |
| `https://www.d7tec.com/lp/answers/` | Your Accounts & Data. No Media Markup | Five questions and answers set as a conversation; the stage is picked with buttons |

Two events exist only on these pages: `calc_use` (first slider move on `/lp/math/`) and `case_select`
(a case study tab on `/lp/proof/`, with `case_name`). A lead from `/lp/math/` carries a `note` line
with the three numbers once the visitor has moved a slider; no other page sends a note.

**Keyword map** (starting point; validate volumes and CPCs in Keyword Planner before spending):

| Ad group | Landing URL | Seed keywords (phrase / exact) |
|---|---|---|
| UA | `?focus=ua` | mobile game user acquisition, mobile game ua agency, user acquisition agency for games, mobile game marketing agency, game growth agency, managed ua mobile games |
| Creative | `?focus=creative` | mobile game ad creatives, playable ads agency, ugc ads for mobile games, game ad creative studio, mobile game video ads |
| ASO | `?focus=aso` | aso for mobile games, app store optimization agency games, custom product pages agency, mobile game aso agency |
| Soft launch | `?focus=softlaunch` | mobile game soft launch, soft launch marketing, soft launch ua, game kpi validation |
| Launch | `?focus=launch` | mobile game launch marketing, game launch agency, go to market mobile game |
| Brand | `/` | d7tec, d7 tec |

Negative keywords for every group: jobs, job, career, salary, internship, course, tutorial, free,
download, apk, mod, cheat, hack, template, "what is", definition, unity asset, play online.

**Tagging.** Turn on auto-tagging in Google Ads (adds `gclid`). For other networks use
`utm_source`, `utm_medium=cpc`, `utm_campaign`, `utm_term`, `utm_content`. All of them, plus
`gclid`, `gbraid`, `wbraid`, `fbclid`, `ttclid`, `msclkid` and `li_fat_id`, land in the lead email.

**Before spending:** the proof numbers, the results cards and the control room still hold sample
figures, and the page no longer carries a "sample data" note. Replace them with real, sourced
figures first: Google Ads can disapprove ads for unverifiable claims, and prospects will ask.

## 6. Search Console

1. search.google.com/search-console → Add property → URL prefix `https://www.d7tec.com/`.
2. Choose "HTML tag", copy the `<meta name="google-site-verification" …>` tag and paste it over the
   placeholder comment in `index.html` `<head>`. Deploy, then press Verify.
   (A DNS TXT record in Cloudflare on a Domain property also works and covers every subdomain.)
3. Sitemaps → submit `sitemap.xml`.

## 7. Security

- A Content-Security-Policy `<meta>` on every page limits scripts to this site, Google, Firebase and
  Clarity, and form posts to Web3Forms. Adding a new third-party tool means adding its hosts there.
- Google Ads also reports each conversion to the visitor's local Google domain (`www.google.co.il`,
  `www.google.de`, …). A CSP cannot wildcard a TLD, so `connect-src` lists the main markets by hand.
  A visitor from an unlisted country is still counted through `www.google.com`; add a market's
  domain to that list (in the four English pages and `404.html`, then run the build) when it matters.
- GA4 sends consented hits to the bare host `analytics.google.com` as well as to its subdomains.
  `*.analytics.google.com` does not cover the bare host, so `connect-src` lists both.
- No inline scripts, no secrets in the repository, fonts and icons are self-hosted.
- Add these response headers on the host (Render dashboard → the static site → Headers, path `/*`):
  `Strict-Transport-Security: max-age=31536000; includeSubDomains`,
  `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- Restrict the Firebase web API key to `https://www.d7tec.com/*` (Google Cloud console → Credentials)
  and keep Firestore / Storage rules closed if those products are ever enabled.

## 8. Sharing previews (WhatsApp, Slack, LinkedIn)

`assets/og.jpg` (1200×630, under 100 KB; WhatsApp ignores images above roughly 300 KB) is the preview
image. It is rendered from the hero markup: run `python3 tools/og.py` (needs Google Chrome and
ImageMagick) after the hero changes, bump the `?v=` on the `og:image` URLs in `index.html`, then
rebuild.

Apps cache previews per page URL, so an old image can keep showing after a deploy. Test with a fresh
URL such as `https://www.d7tec.com/?v=2`. In Telegram, send the page URL to `@WebpageBot` to refresh
its preview. Always share the `https://www.` address, never a shortened link.

## 9. Languages

English is the source language. `index.html`, `privacy.html`, `cookies.html` and `accessibility.html`
in the repository root are the only pages edited by hand. Russian, French, German and Spanish are
generated into `/ru/`, `/fr/`, `/de/` and `/es/`.

```bash
python3 tools/build.py
```

The build:

- reads every piece of text from the English pages and from the scripts (`t('…')` / `th('…')` calls)
  and writes the list to `i18n/source.json`;
- looks each string up in `i18n/<lang>.json` (`{"English": "Translation"}`) and writes the translated
  pages, `assets/js/lang/<lang>.js` (strings used by the cookie banner, the form and the
  accessibility menu) and `sitemap.xml` with hreflang alternates;
- refreshes the generated blocks in the English pages: canonical and hreflang tags
  (`<!--i18n:head-->`) and the language switcher (`<!--i18n:switch-->`);
- lists every string that has no translation yet. Untranslated strings stay in English on the page.

After changing any English text: run the build, add the strings it reports as missing to the four
`i18n/<lang>.json` files, run it again and commit the generated files together with the source.
`python3 tools/check_i18n.py de` checks one translation file without writing anything.

Rules for translations: keep inline HTML tags and `&amp;` exactly as in the English string, and keep
the form values in English (`data-stage`, `data-pack`, `<option value>`): they go into the lead email
and the analytics events, so reports stay in one language whatever page the lead came from.

To add a language, add it to `LANGS` in `tools/build.py` and create its `i18n/<code>.json`.
Type: Apple devices use the system face (SF Pro); every other device uses Manrope (variable font,
self-hosted in `assets/fonts/`, Latin and Cyrillic subsets), which `assets/js/boot.js` preloads only
where it is needed. A new language outside those scripts also needs a font file. To use Manrope
everywhere, put it first in `--font` in `assets/css/site.css`. Weights in use: 600 headings and
buttons, 400 text.

Ads in another language should land on that language: `https://www.d7tec.com/de/?focus=ua`.

## 10. Local preview

```bash
python3 -m http.server 4173
```
