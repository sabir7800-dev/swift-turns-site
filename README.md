# Swift Turnover Ltd website

Marketing site for Swift Turnover Ltd, a cleaning company covering North & North West London
(Airbnb turnovers, deep cleans, end of tenancy, regular housekeeping).

Live at https://swiftturnoverltd.co.uk/

Plain static HTML, CSS and JavaScript: no build step, no dependencies.

## Folder layout

```
index.html          Home page (services, pricing, FAQ, booking form)
privacy.html        Privacy notice
thank-you.html      Shown after the booking form is sent
assets/
  css/styles.css    All styles
  js/main.js        Footer year, scroll reveal, card tilt, "Book this clean" service preselect
  images/           Logo
  images/icons/     Favicons and Apple touch icon
_headers            Netlify security headers
_redirects          Netlify redirects (old swiftturns.co.uk domain, old /logo.png path)
robots.txt
sitemap.xml
```

## Preview locally

From this folder:

```
python3 -m http.server 8090
```

Then open http://localhost:8090/

Pages use root-relative paths (`/assets/...`), so open them through a local server rather than
double-clicking the HTML file. `_headers` and `_redirects` only take effect on Netlify.

## Deploying

The site is hosted on Netlify and linked to the GitHub repo `sabir7800-dev/swift-turns-site`.
Every push to the `main` branch deploys automatically. Work on another branch and merge to `main`
when it's ready to go live.

The publish directory is the repo root, so every file here is public. Don't add drafts or old
copies to this folder.

## Booking form

The form in `index.html` uses Netlify Forms (`data-netlify="true"`, `netlify-honeypot="bot-field"`).
Submissions appear under **Forms** in the Netlify dashboard. Email alerts are set up in
Forms → Settings & usage → Form notifications. After a successful submission Netlify sends the
visitor to `/thank-you.html`.

If you rename the form or its fields, keep the hidden `form-name` input in sync with the form's
`name` attribute, or Netlify will stop recording submissions.
