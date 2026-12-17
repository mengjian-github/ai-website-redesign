// Compatibility entry point for the platform-generated ./shipsite-funnel module.
// When the platform supplies lib/shipsite-funnel.js, Node and Next resolve that
// file first. This directory keeps earlier scaffold checkouts buildable.
function readOffer(element) {
  const offerId = element.getAttribute('data-shipsite-offer') || '';
  const moment = element.getAttribute('data-shipsite-moment') || 'page';
  const variant = element.getAttribute('data-variant') || '';
  return {
    offer: { id: offerId, tierId: element.getAttribute('data-product') || '', button: '', terms: '', href: element.getAttribute('href') || '' },
    moment,
    variant,
    experiment: element.getAttribute('data-experiment') || undefined,
  };
}

export const eventAliases=Object.freeze({});

export function installShipsiteFunnel(track, mayReport = () => true) {
  if (typeof window === 'undefined') return () => {};
  const shown = new WeakSet();
  const report = (name, element, extra = {}) => {
    if (!mayReport()) return;
    const detail = readOffer(element);
    track(name, {
      offer: detail.offer.id,
      tier: detail.offer.tierId,
      moment: detail.moment,
      variant: detail.variant,
      ...(detail.experiment ? { experiment: detail.experiment } : {}),
      ...extra,
    });
  };
  const reveal = (root) => {
    const elements = [];
    if (root instanceof Element && root.matches('[data-shipsite-paywall]')) elements.push(root);
    if (root instanceof Element) elements.push(...root.querySelectorAll('[data-shipsite-paywall]'));
    for (const element of elements) {
      if (shown.has(element)) continue;
      shown.add(element);
      const where = element.getAttribute('data-shipsite-paywall') || element.getAttribute('data-shipsite-moment') || 'result';
      report('paywall_shown', element, { where });
    }
  };
  const click = (event) => {
    const element = event.target instanceof Element ? event.target.closest('[data-shipsite-cta]') : null;
    if (element) report('cta_click', element);
  };
  const observer = new MutationObserver((entries) => {
    for (const entry of entries) {
      if (entry.type === 'attributes') reveal(entry.target);
      for (const node of entry.addedNodes) reveal(node);
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-shipsite-paywall', 'data-shipsite-moment', 'hidden'] });
  document.addEventListener('click', click, true);
  reveal(document.documentElement);
  return () => {
    observer.disconnect();
    document.removeEventListener('click', click, true);
  };
}

export default installShipsiteFunnel;
