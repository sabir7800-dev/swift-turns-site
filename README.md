# Swift Turnover Ltd website

Marketing site for Swift Turnover Ltd, a cleaning company based in Haringey and also covering
Islington, Barnet and Enfield (Airbnb turnovers, end of tenancy, deep cleans, regular cleaning and housekeepers).

Live at https://swiftturnoverltd.co.uk/

Plain static HTML, CSS and JavaScript: no build step, no frameworks, no dependencies.

## Folder layout

```
index.html                       Home page (price checker, services, prices, FAQ)
airbnb-cleaning/index.html       Ad landing page: Airbnb / short-let turnovers
end-of-tenancy-cleaning/index.html
regular-cleaning/index.html      Includes the housekeeper service
deep-cleaning/index.html
about.html, privacy.html, terms.html
thank-you.html                   Shown after a booking request (noindex; counts as the conversion)
favicon.ico
assets/
  css/styles.css                 All styles
  js/prices.js                   EVERY PRICE ON THE SITE (see below)
  js/checker.js                  Price checker and booking form wiring
  js/consent.js                  Cookie banner + Google Consent Mode v2 defaults
  js/tracking.js                 Google tag hooks (off until you add your tag ID)
  js/main.js                     Footer year, prices into the page, scroll reveal
  fonts/                         Self-hosted Inter (SIL Open Font License, see OFL.txt)
  images/                        Logo (WebP for the page, PNG for sharing), og-image.jpg, icons.svg
  images/icons/                  Favicons and Apple touch icon
tools/sync-prices.mjs            Copies prices.js into the HTML and structured data
_headers                         Netlify security headers (incl. Content-Security-Policy)
_redirects                       Old domain, old logo path, root icon paths
robots.txt, sitemap.xml
```

## Changing prices

1. Edit `assets/js/prices.js`. It's the only place prices live.
2. Run `node tools/sync-prices.mjs` from this folder.

The pages and price checker read `prices.js` in the browser, so they always show the new prices.
Step 2 updates the copies baked into the HTML (what Google and visitors without JavaScript see),
the "from £N" in landing page titles and descriptions, and the business structured data.

## Preview locally

```
python3 -m http.server 8090
```

Then open http://localhost:8090/. `_headers` and `_redirects` only take effect on Netlify.

## Deploying

Hosted on Netlify, linked to the GitHub repo `sabir7800-dev/swift-turns-site`. Every push to `main`
deploys automatically. The publish directory is the repo root, so every file here is public: don't
add drafts or old copies. Test risky changes on a Netlify Deploy Preview (open a pull request) first.

## Booking form

Every page with a price checker has the same Netlify form (`name="quote-form"`, honeypot and
reCAPTCHA). Hidden fields carry the service, property size (bedrooms), bathrooms, frequency, hours, extras, price shown and landing page. Submissions appear under
**Forms** in Netlify; email alerts are in Forms → Settings & usage → Form notifications. Keep the
fields identical on every page, or Netlify may drop the ones it didn't detect.

The booking card is a 3-step flow (your clean → pick a date → your details) on that one form;
without JavaScript it shows as one long form. On sending, `checker.js` adds a booking reference
(e.g. ST-4821) and `booking.js` adds any `gclid` / `utm_*` values from the ad link. The thank-you
page shows the visitor's choices and, once set up, a £20 deposit button.

**Stripe deposit:** paste your Payment Link into `STRIPE_DEPOSIT_LINK` at the top of
`assets/js/booking.js`, and in Stripe set the link's confirmation to redirect to
https://swiftturnoverltd.co.uk/booking-confirmed.html. The button stays hidden until then.

Run `node tools/check-forms.mjs` before deploying: it fails if any page's form is missing a Netlify
attribute or the hidden `form-name` field, or if the pages' field names differ.

**Form detection must be switched on in Netlify** (Project configuration → Forms → Enable form
detection), then redeploy. New Netlify projects, including drag-and-drop ones, start with it off;
while it's off, sending the form returns a 404 page and nothing is recorded.

## Tracking (Google Ads)

Open `assets/js/tracking.js` and replace the placeholders at the top:

- `GOOGLE_TAG_ID`: your `AW-` ID
- `CONV_LABEL_FORM`, `CONV_LABEL_CALL`, `CONV_LABEL_WHATSAPP`: the labels of those three conversions
- `CONV_LABEL_PHONE_SNIPPET`: the label of the "Calls from website" conversion (Google swaps the
  number 0333 054 0769 for a tracking number for ad visitors, so always write it exactly like that)

While `GOOGLE_TAG_ID` is still `AW-XXXXXXXXX` nothing loads and nothing is sent. Ad cookies stay
off until a visitor clicks Accept (Google Consent Mode v2, in `consent.js`).

What counts: a form conversion on `thank-you.html`, only when the visitor really sent the form in
that tab (reloading the page doesn't count again); a call conversion on every `tel:` tap; a
WhatsApp conversion on every `wa.me` tap. Events also sent: `call_click`, `whatsapp_click`,
`price_viewed` and `booking_submitted`. With consent, the email and phone from the form are passed
for enhanced conversions.

## Landing pages

The four landing pages share one layout (minimal header, price checker pre-set to the service).
Every page shares the same footer and sticky mobile bar (Get price · WhatsApp · Call); the home,
about, legal and thank-you pages share the full header with the mobile menu. If you change a
shared part (header, footer, mobile bar, booking form), change it on every page.
