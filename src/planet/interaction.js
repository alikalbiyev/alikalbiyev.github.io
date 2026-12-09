import { Raycaster, Vector2 } from 'three';
import { buildingPage, forgetWorld, readWorld, saveWorld } from '../world-state.js';
import { createEntranceTransition } from './entrance-transition.js';

export function bindExploration(home, { canvas, camera, planet, character, buildings, movement, render, resize, setCameraMode }) {
  const start = home.querySelector('.explore-button');
  const exit = home.querySelector('.exit-exploration');
  const controls = home.querySelector('.exploration-controls');
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const root = new URL('.', location.href);
  const transition = createEntranceTransition(camera, render);
  let exploring = false;
  let entering = false;
  let frame = 0;
  let previousTime = 0;

  function advance(time) {
    const delta = Math.min(0.1, Math.max(0, (time - previousTime) / 1000));
    previousTime = time;
    const moving = movement.update(delta);
    render();
    frame = moving ? requestAnimationFrame(advance) : 0;
  }

  function setExploring(active) {
    exploring = active;
    home.classList.toggle('is-exploring', active);
    controls.hidden = !active;
    start.setAttribute('aria-expanded', String(active));
    if (active) canvas.setAttribute('aria-describedby', 'exploration-instructions');
    else canvas.removeAttribute('aria-describedby');
    buildings.setActive(active);
    setCameraMode(active);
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
    return true;
  }

  buildings.setEntryHandler((id, target) => {
    if (!exploring || entering) return;
    entering = true;
    cancelWalk();
    movement.pause();
    record();
    buildings.setActive(false);
    render();
    transition.start(target, buildingPage(root, id));
  });

  start.addEventListener('click', () => {
    setExploring(true);
    resize();
    exit.focus();
  });

  exit.addEventListener('click', () => {
    if (entering) return;
    cancelWalk();
    movement.reset();
    forgetWorld(root);
    setExploring(false);
    resize();
    start.focus();
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!exploring || entering || event.pointerType === 'touch') return;
    if (buildings.hover(buildings.pick(event))) render();
  });

  canvas.addEventListener('pointerleave', () => {
    if (exploring && !entering && buildings.hover(null)) render();
  });

  // Browsers dispatch a click for either a mouse click or a touch tap.
  canvas.addEventListener('click', (event) => {
    if (!exploring || entering || event.button !== 0) return;

    const building = buildings.pick(event);
    if (building) {
      if (buildings.hover(building)) render();
      buildings.enter(building);
      return;
    }
    if (buildings.hover(null)) render();

    const { left, top, width, height } = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2);
    raycaster.setFromCamera(pointer, camera);

    const [hit] = raycaster.intersectObject(planet, false);
    if (!hit) return;

    if (movement.walkTo(hit.point) && !frame) {
      previousTime = performance.now();
      frame = requestAnimationFrame(advance);
    }
  });

  start.disabled = false;
  if (restore()) resize();

  window.addEventListener('pagehide', () => {
    if (exploring && !entering) record();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && restore()) {
      resize();
      exit.focus({ preventScroll: true });
    }
  });
}
