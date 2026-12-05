// Our Google rating and number of reviews: the only place to change them.
// After changing them, run `node tools/sync-prices.mjs` so the pages and Google's structured data match.
// Only ever use the real figures from our Google Business Profile.

window.SWIFT_REVIEWS = {
  rating: 5.0,
  count: 5,
  // The count is always sent to Google in the hidden structured data. To show it to visitors
  // as well ("5.0 on Google · 5 reviews"), change this to true.
  showCount: false,
  writeReviewUrl: 'https://search.google.com/local/writereview?placeid=ChIJPeZVpR4NGKkREAzi_I_GBns',
};

window.SWIFT_REVIEWS.resolve = function (key) {
  const reviews = window.SWIFT_REVIEWS;
  if (key === 'rating') return reviews.rating.toFixed(1);
  if (key === 'count') return String(reviews.count);
  return undefined;
};

if (typeof document !== 'undefined') {
  document.querySelectorAll('[data-review-count]').forEach((el) => {
    el.hidden = !window.SWIFT_REVIEWS.showCount;
  });
  document.querySelectorAll('[data-review]').forEach((el) => {
    const value = window.SWIFT_REVIEWS.resolve(el.dataset.review);
    if (value !== undefined) el.textContent = value;
  });
}
