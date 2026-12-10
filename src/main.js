import { revealPage, waitForPageStyles } from './page-loading.js';
import { setupWorldReturn } from './world-state.js';

async function initialize() {
  const styles = waitForPageStyles();
  const stage = document.querySelector('.planet-stage');
  if (!stage) {
    const returnLink = document.querySelector('.scrapbook-header a.return-button');
    const arrivedFromWorld = returnLink ? setupWorldReturn(returnLink) : false;
    await styles;
    revealPage(arrivedFromWorld);
    return;
  }

  try {
    const [{ mountPlanet }] = await Promise.all([import('./planet/view.js'), styles]);
    revealPage(mountPlanet(stage));
  } catch (error) {
    stage.querySelector('canvas').hidden = true;
    stage.querySelector('.planet-fallback').hidden = false;
    console.warn('Could not initialize the planet preview.', error);
    await styles;
    revealPage();
  }
}

initialize();
