/* D7Tec · site configuration
   Everything here is a PUBLIC identifier by design: these values are visible to every visitor
   in any website. Never put a real secret (private API key, service-account JSON, password)
   in this file or anywhere else in this repository. See SETUP.md for where each value comes from.
   A tool stays switched off for as long as its value is empty. */
export const CONFIG = {
  /* Google Analytics 4: web data stream Measurement ID, e.g. 'G-XXXXXXXXXX' */
  ga4Id: 'G-2N7FMDF5XT',

  /* Firebase web app config (Project settings → Your apps → SDK setup and configuration).
     Example: { apiKey: '…', authDomain: '…', projectId: '…', appId: '…', measurementId: 'G-…' }
     When set, Firebase Analytics becomes the GA4 initialiser for its measurementId.
     Left off on purpose: the site has no Firebase feature, and running Firebase Analytics next to
     the Google tag above would count every visit twice (Firebase project: d7tec-b8197). */
  firebase: null,
  firebaseSdk: '13.4.0',

  /* Google Ads: account tag id ('AW-XXXXXXXXXX') and the conversion label of the "Lead" action */
  googleAds: { id: 'AW-18434205706', leadLabel: '5neqCKb85scdEIrQjtZE', leadValue: 0, currency: 'USD' },

  /* Microsoft Clarity (heatmaps and session recordings): project id */
  clarityId: 'zpt34dryeq',

  /* Web3Forms access key: emails each lead to the inbox the key was created for */
  web3formsKey: '31fddfdf-ea3c-415b-9b39-ead2e3fcdfea',

  /* Booking page (Cal.com, Calendly, Google Calendar…): full https:// link. When set, the form
     offers a calendar slot right after a lead is sent. */
  bookingUrl: 'https://cal.com/d7tec/intro',

  /* Cookie consent: bump `version` whenever the list of tools or purposes changes (re-asks everyone) */
  consent: { version: 1, maxAgeDays: 180 }
};
