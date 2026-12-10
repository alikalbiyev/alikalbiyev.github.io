const worldStateKey = 'portfolioWorld';
const arrivalStateKey = 'portfolioWorldArrival';
const marker = 'world';
const layoutVersion = 4;

function stateValue(value, length) {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}

function validSnapshot(snapshot) {
  return snapshot?.layoutVersion === layoutVersion
    && stateValue(snapshot.position, 3) && stateValue(snapshot.orientation, 4)
    && stateValue(snapshot.planetRotation, 4) && stateValue(snapshot.camera?.position, 3)
    && stateValue(snapshot.camera.orientation, 4) && Number.isFinite(snapshot.camera.zoom) && snapshot.camera.zoom > 0;
}

function storageKey(root) {
  return `portfolio-world:${root.pathname}`;
}

function latestWorld(root) {
  try {
    const snapshot = JSON.parse(sessionStorage.getItem(storageKey(root)));
    return validSnapshot(snapshot) ? snapshot : null;
  } catch {
    return null;
  }
}

export function saveWorld(root, snapshot) {
  snapshot = { ...snapshot, layoutVersion, historyKey: window.navigation?.currentEntry?.key };
  history.replaceState({ ...history.state, [worldStateKey]: snapshot }, '');
  try {
    sessionStorage.setItem(storageKey(root), JSON.stringify(snapshot));
  } catch {
    // Per-entry history still supports Back and Return to World without storage.
  }
}

export function forgetWorld(root) {
  history.replaceState({ ...history.state, [worldStateKey]: null }, '');
  try {
    sessionStorage.removeItem(storageKey(root));
  } catch {
    // The current history entry has already been cleared.
  }
}

export function readWorld(root) {
  const current = new URL(location.href);
  if (current.searchParams.get(marker) === 'resume') {
    const snapshot = latestWorld(root);
    current.searchParams.delete(marker);
    history.replaceState({ ...history.state, [worldStateKey]: snapshot }, '', current);
  }
  const snapshot = history.state?.[worldStateKey];
  return validSnapshot(snapshot) ? snapshot : null;
}

export function buildingPage(root, id) {
  const target = new URL(`./${id}/`, root);
  target.searchParams.set(marker, 'entry');
  return target;
}

export function setupWorldReturn(link) {
  const homeHref = link.getAttribute('href');
  const root = new URL(link.href);
  const current = new URL(location.href);
  const referrer = document.referrer ? new URL(document.referrer) : null;
  const fromHome = referrer?.origin === root.origin
    && (referrer.pathname === root.pathname || referrer.pathname === `${root.pathname}index.html`);
  const enteringFromWorld = current.searchParams.get(marker) === 'entry' && fromHome;

  if (current.searchParams.get(marker) === 'entry') {
    current.searchParams.delete(marker);
    history.replaceState({ ...history.state, [arrivalStateKey]: fromHome }, '', current);
  }

  function refreshLink() {
    const target = new URL(root);
    target.searchParams.set(marker, 'resume');
    link.setAttribute('href', latestWorld(root) ? target.href : homeHref);
  }

  refreshLink();
  window.addEventListener('pageshow', refreshLink);

  const arrivedFromWorld = history.state?.[arrivalStateKey] === true;
  link.addEventListener('click', (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (arrivedFromWorld && history.length > 1) {
      event.preventDefault();
      history.back();
      return;
    }

    const historyKey = latestWorld(root)?.historyKey;
    const navigation = window.navigation;
    const entry = historyKey && navigation?.entries().find(item => item.key === historyKey);
    if (entry && entry.index < navigation.currentEntry.index) {
      event.preventDefault();
      navigation.traverseTo(historyKey).committed.catch(() => location.assign(link.href));
    }
  });
  return enteringFromWorld;
}
