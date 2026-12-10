import { Raycaster, Vector2 } from 'three';
import { prefetchPage } from '../navigation-prefetch.js';
import { coverPage, revealPage } from '../page-loading.js';
import { buildingPage, forgetWorld, readWorld, saveWorld } from '../world-state.js';
import { createEntranceTransition } from './entrance-transition.js';

export function bindExploration(home, { canvas, camera, planet, character, buildings, movement, tracking, audio, walkSurfaces, render, resize, setCameraMode }) {
  const start = home.querySelector('.explore-button');
  const exit = home.querySelector('.exit-exploration');
  const controls = home.querySelector('.exploration-controls');
  const hint = controls.querySelector('.exploration-hint');
  const raycaster = new Raycaster();
  const surfaces = [planet, ...walkSurfaces];
  const pointer = new Vector2();
  const root = new URL('.', location.href);
  const tutorialKey = `portfolio-exploration-tutorial:${root.pathname}`;
  const transition = createEntranceTransition(camera, render);
  let exploring = false;
  let entering = false;
  let frame = 0;
  let previousTime = 0;
  let tutorialShown = false;
  let hintAnimation;

  function hideHint() {
    hintAnimation?.cancel();
    hintAnimation = undefined;
    hint.textContent = '';
  }

  function showHint(delay) {
    hideHint();
    hint.textContent = 'Move closer to the doors to interact.';
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240;
    const animation = hint.animate([{ opacity: 1 }, { opacity: 0 }], { delay, duration, easing: 'ease-out', fill: 'forwards' });
    hintAnimation = animation;
    animation.onfinish = () => {
      if (hintAnimation === animation) hideHint();
    };
  }

  function showTutorial() {
    if (tutorialShown) return;
    tutorialShown = true;
    try {
      if (sessionStorage.getItem(tutorialKey)) return;
      sessionStorage.setItem(tutorialKey, 'seen');
    } catch {
      // The first start on this page still shows the hint when storage is unavailable.
    }
    showHint(5000);
  }

  function advance(time) {
    const delta = Math.min(0.1, Math.max(0, (time - previousTime) / 1000));
    previousTime = time;
    const moving = movement.update(delta);
    const following = tracking.update(delta);
    audio.updatePosition(character.position);
    render();
    frame = moving || following ? requestAnimationFrame(advance) : 0;
  }

  function requestFrame() {
    if (frame) return;
    previousTime = performance.now();
    frame = requestAnimationFrame(advance);
  }

  function readPointer(event) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return false;
    pointer.set(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2);
    return Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1;
  }

  function setExploring(active, withClick = false) {
    exploring = active;
    home.classList.toggle('is-exploring', active);
    controls.hidden = !active;
    start.setAttribute('aria-expanded', String(active));
    if (active) canvas.setAttribute('aria-describedby', 'exploration-instructions');
    else canvas.removeAttribute('aria-describedby');
    buildings.setActive(active);
    setCameraMode(active);
    audio.setExploring(active, withClick);
  }

  function cancelWalk() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function record() {
    saveWorld(root, {
      position: character.position.toArray(),
      orientation: character.quaternion.toArray(),
      planetRotation: planet.quaternion.toArray(),
      camera: { position: camera.position.toArray(), orientation: camera.quaternion.toArray(), zoom: camera.zoom },
    });
  }

  function restore() {
    hideHint();
    transition.reset();
    entering = false;
    cancelWalk();
    const snapshot = readWorld(root);
    if (!snapshot) return false;

    setExploring(true);
    movement.restore(snapshot);
    camera.position.fromArray(snapshot.camera.position);
    camera.quaternion.fromArray(snapshot.camera.orientation);
    camera.zoom = snapshot.camera.zoom;
    tracking.sync();
    audio.updatePosition(character.position, true);
    requestFrame();
    return true;
  }

  buildings.setEntryHandler((id, target) => {
    if (!exploring || entering) return;
    entering = true;
    const destination = buildingPage(root, id);
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) prefetchPage(destination);
    hideHint();
    cancelWalk();
    movement.pause();
    audio.enterBuilding(reducedMotion);
    record();
    buildings.setActive(false);
    render();
    transition.start(target, destination);
  });

  start.addEventListener('click', () => {
    setExploring(true);
    audio.updatePosition(character.position, true);
    audio.start();
    showTutorial();
    tracking.sync();
    resize();
    requestFrame();
    exit.focus();
  });

  exit.addEventListener('click', () => {
    if (entering) return;
    hideHint();
    cancelWalk();
    movement.reset();
    forgetWorld(root);
    setExploring(false, true);
    resize();
    start.focus();
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!exploring || entering || event.pointerType === 'touch') return;
    if (buildings.hover(readPointer(event) ? buildings.pick(pointer) : null)) render();
  });

  canvas.addEventListener('pointerleave', () => {
    if (exploring && !entering && buildings.hover(null)) render();
  });

  // Browsers dispatch a click for either a mouse click or a touch tap.
  canvas.addEventListener('click', (event) => {
    if (!exploring || entering || event.button !== 0 || !readPointer(event)) return;
    audio.gesture();

    const building = buildings.pick(pointer);
    if (building) {
      if (buildings.hover(building)) render();
      if (!buildings.enter(building)) showHint(3000);
      return;
    }
    if (buildings.hover(null)) render();

    raycaster.setFromCamera(pointer, camera);

    const [hit] = raycaster.intersectObjects(surfaces, false);
    if (!hit) return;

    // Capture the local destination using the same globe transform that produced this frame.
    if (movement.walkTo(planet.worldToLocal(hit.point).normalize())) requestFrame();
  });

  document.querySelector('.site-header nav').addEventListener('click', (event) => {
    if (!exploring || entering || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.target.closest('a[href]:not([aria-current])')) audio.navigate();
  });

  start.disabled = false;
  const restored = restore();

  window.addEventListener('pagehide', (event) => {
    if (exploring && !entering) record();
    // A cached page can still contain the outgoing zoomed camera frame.
    if (exploring && event.persisted) coverPage();
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted || !exploring) return;
    const reopened = restore();
    if (!reopened) {
      movement.reset();
      setExploring(false);
    }
    resize();
    revealPage(reopened);
    if (reopened) exit.focus({ preventScroll: true });
  });
  return restored;
}
