const prefetched = new Set();

export function prefetchPage(destination) {
  const url = new URL(destination, location.href);
  if (url.origin !== location.origin || url.href === location.href || prefetched.has(url.href)
    || navigator.connection?.saveData) return;

  if (HTMLScriptElement.supports?.('speculationrules')) {
    const hints = document.createElement('script');
    hints.type = 'speculationrules';
    hints.textContent = JSON.stringify({ prefetch: [{ urls: [url.href], eagerness: 'immediate' }] });
    document.head.append(hints);
  } else {
    const link = document.createElement('link');
    if (!link.relList.supports('prefetch')) return;
    link.rel = 'prefetch';
    link.href = url.href;
    document.head.append(link);
  }
  prefetched.add(url.href);
}

export function bindNavigationPrefetch() {
  const navigation = document.querySelector('.site-header nav');
  function prefetchLink(event) {
    const link = event.target.closest('a[href]:not([aria-current])');
    if (link) prefetchPage(link.href);
  }
  navigation?.addEventListener('pointerover', prefetchLink);
  navigation?.addEventListener('focusin', prefetchLink);
}
