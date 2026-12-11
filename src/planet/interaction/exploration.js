import { Raycaster, Vector2 } from 'three';
import { prefetchPage } from '../../site/navigation-prefetch.js';
import { coverPage, revealPage } from '../../site/page-loading.js';
import { buildingPage, forgetWorld, readWorld, saveWorld } from '../../site/world-state.js';
import { createEntranceTransition } from './entrance-transition.js';

export function bindExploration(home, {
  canvas, camera, planet, character, buildings, movement, tracking, audio,
  walkSurfaces, pickTerrain, render, resize, setCameraMode,
}) {
  const start = home.querySelector('.explore-button');
  const exit = home.querySelector('.exit-exploration');
  const controls = home.querySelector('.exploration-controls');
  const hint = controls.querySelector('.exploration-hint');
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const root = new URL('.', location.href);
  const tutorialKey = `portfolio-exploration-tutorial:${root.pathname}`;
  const transition = createEntranceTransition(camera, render);
  let exploring = false;
  let entering = false;
  let frame = 0;
  let hoverFrame = 0;
  let pendingHover;
  let previousTime = 0;
  let resumeWalk = false;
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
    applyHover();
    const delta = Math.min(0.1, Math.max(0, (time - previousTime) / 1000));
    previousTime = time;
    // Subdivide slower frames so turning and the gait do not take one large step.
    const steps = Math.max(1, Math.ceil(delta * 30));
    let moving = false;
    let following = false;
    for (let step = 0; step < steps; step++) {
      moving = movement.update(delta / steps);
      following = tracking.update(delta / steps);
    }
    audio.updatePosition(character.position);
    render();
    frame = moving || following ? requestAnimationFrame(advance) : 0;
  }

  function requestFrame() {
    if (frame) return;
    cancelHoverFrame();
    if (document.hidden) {
      resumeWalk = true;
      return;
    }
    previousTime = performance.now();
    frame = requestAnimationFrame(advance);
  }

  function readPointer(event) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return false;
    pointer.set(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2);
    return Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1;
  }

  function applyHover() {
    if (pendingHover === undefined) return false;
    const event = pendingHover;
    pendingHover = undefined;
    return buildings.hover(event && readPointer(event) ? buildings.pick(pointer) : null);
  }

  function queueHover(event) {
    pendingHover = event;
    if (frame || hoverFrame) return;
    hoverFrame = requestAnimationFrame(() => {
      hoverFrame = 0;
      if (applyHover()) render();
    });
  }

  function cancelHoverFrame() {
    if (!hoverFrame) return;
    cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
  }

  function clearHoverQueue() {
    cancelHoverFrame();
    pendingHover = undefined;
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
    resumeWalk = false;
    clearHoverQueue();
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
    queueHover(event);
  });

  canvas.addEventListener('pointerleave', () => {
    if (exploring && !entering) queueHover(null);
  });

  // Browsers dispatch a click for either a mouse click or a touch tap.
  canvas.addEventListener('click', (event) => {
    if (!exploring || entering || event.button !== 0 || !readPointer(event)) return;
    clearHoverQueue();
    audio.gesture();

    const building = buildings.pick(pointer);
    if (building) {
      if (buildings.hover(building)) render();
      if (!buildings.enter(building)) showHint(3000);
      return;
    }
    if (buildings.hover(null)) render();

    raycaster.setFromCamera(pointer, camera);

    const ground = pickTerrain(raycaster);
    const [model] = raycaster.intersectObjects(walkSurfaces, false);
    const hit = ground && (!model || ground.distance <= model.distance) ? ground : model;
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

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        resumeWalk = true;
      }
      clearHoverQueue();
    } else if (resumeWalk) {
      resumeWalk = false;
      requestFrame();
    }
  });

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
