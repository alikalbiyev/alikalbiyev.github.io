import { Raycaster, Vector2 } from 'three';

export function bindExploration(home, { canvas, camera, planet, movement, render, resize }) {
  const start = home.querySelector('.explore-button');
  const exit = home.querySelector('.exit-exploration');
  const controls = home.querySelector('.exploration-controls');
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  let exploring = false;
  let frame = 0;
  let previousTime = 0;

  function advance(time) {
    const delta = Math.min(0.1, Math.max(0, (time - previousTime) / 1000));
    previousTime = time;
    const moving = movement.update(delta);
    render();
    frame = moving ? requestAnimationFrame(advance) : 0;
  }

  start.addEventListener('click', () => {
    exploring = true;
    home.classList.add('is-exploring');
    controls.hidden = false;
    start.setAttribute('aria-expanded', 'true');
    canvas.setAttribute('aria-describedby', 'exploration-instructions');
    resize();
    exit.focus();
  });

  exit.addEventListener('click', () => {
    exploring = false;
    cancelAnimationFrame(frame);
    frame = 0;
    movement.reset();

    home.classList.remove('is-exploring');
    controls.hidden = true;
    start.setAttribute('aria-expanded', 'false');
    canvas.removeAttribute('aria-describedby');
    resize();
    start.focus();
  });

  // Browsers dispatch a click for either a mouse click or a touch tap.
  canvas.addEventListener('click', (event) => {
    if (!exploring || event.button !== 0) return;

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
}
