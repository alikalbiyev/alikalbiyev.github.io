import { bindNavigationPrefetch } from './site/navigation-prefetch.js';
import { revealPage, waitForPageStyles } from './site/page-loading.js';
import { setupProfileCarousel } from './site/profile-carousel.js';
import { readWorld, setupWorldReturn } from './site/world-state.js';

async function initialize() {
  bindNavigationPrefetch();
  const stage = document.querySelector('.planet-stage');
  if (!stage) {
    const returnLink = document.querySelector('.scrapbook-header a.return-button');
    const arrivedFromWorld = returnLink ? setupWorldReturn(returnLink) : false;
    await waitForPageStyles();
    revealPage(arrivedFromWorld);
    return;
  }

  const carousel = document.querySelector('.profile-carousel');
  if (carousel) setupProfileCarousel(carousel);
  const photos = carousel?.querySelectorAll('img');
  const restoringWorld = readWorld(new URL('.', location.href));
  const styles = restoringWorld ? null : waitForPageStyles(photos);

  try {
    const [{ mountPlanet }] = await Promise.all([import('./planet/view.js'), styles]);
    const restored = mountPlanet(stage);
    if (!restored && !styles) await waitForPageStyles(photos);
    revealPage(restored);
  } catch (error) {
    stage.querySelector('canvas').hidden = true;
    stage.querySelector('.planet-fallback').hidden = false;
    console.warn('Could not initialize the planet preview.', error);
    await (styles ?? waitForPageStyles(photos));
    revealPage();
  }
}

initialize();
