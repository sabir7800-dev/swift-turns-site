// Google Consent Mode v2 defaults and a lightweight cookie banner.
// Load this synchronously in <head>, before any Google tag, so nothing is stored until the visitor accepts.
//
// Optional: to use a Google-certified consent platform instead (e.g. Cookiebot, CookieYes),
// add its script above this one in every page's <head> and delete the banner part of this file
// (everything after the gtag('consent', 'default', ...) call).

// Lets the CSS know JavaScript is running (used by the mobile menu), set before the page paints.
document.documentElement.classList.add('js');

window.dataLayer = window.dataLayer || [];
function gtag() {
  window.dataLayer.push(arguments);
}

gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
  functionality_storage: 'granted',
  security_storage: 'granted',
  wait_for_update: 500,
});
gtag('set', 'ads_data_redaction', true);
gtag('set', 'url_passthrough', true);

(function () {
  const STORAGE_KEY = 'swift-cookie-consent';

  const readChoice = () => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return null;
    }
  };

  const saveChoice = (choice) => {
    try {
      localStorage.setItem(STORAGE_KEY, choice);
    } catch (error) {
      // Storage blocked: the choice still applies for this page view.
    }
  };

  const applyChoice = (choice) => {
    const value = choice === 'granted' ? 'granted' : 'denied';
    gtag('consent', 'update', {
      ad_storage: value,
      ad_user_data: value,
      ad_personalization: value,
      analytics_storage: value,
    });
  };

  const storedChoice = readChoice();
  if (storedChoice) applyChoice(storedChoice);

  let banner = null;

  const closeBanner = () => {
    if (!banner) return;
    banner.hidden = true;
    document.body.classList.remove('cookie-banner-open');
  };

  const choose = (choice) => {
    saveChoice(choice);
    applyChoice(choice);
    closeBanner();
  };

  const buildBanner = () => {
    banner = document.createElement('section');
    banner.className = 'cookie-banner';
    banner.setAttribute('aria-label', 'Cookie choices');
    banner.innerHTML = `
      <p>
        Can we use cookies to see which of our Google ads bring in bookings? They stay off unless you accept.
        <a href="/privacy.html#cookies">Cookie details</a>
      </p>
      <div class="cookie-banner-actions">
        <button type="button" class="button button-secondary" data-consent="denied">Reject</button>
        <button type="button" class="button button-secondary" data-consent="granted">Accept</button>
      </div>`;
    banner.querySelectorAll('[data-consent]').forEach((button) => {
      button.addEventListener('click', () => choose(button.dataset.consent));
    });
    document.body.appendChild(banner);
  };

  const openBanner = () => {
    if (!banner) buildBanner();
    banner.hidden = false;
    document.body.classList.add('cookie-banner-open');
  };

  window.swiftConsent = {
    get: () => readChoice() || 'denied',
    open: openBanner,
  };

  document.addEventListener('DOMContentLoaded', () => {
    if (!storedChoice) openBanner();
    document.querySelectorAll('.js-cookie-settings').forEach((button) => {
      button.addEventListener('click', openBanner);
    });
  });
})();
