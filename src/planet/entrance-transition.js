import { MathUtils } from 'three';

export function createEntranceTransition(camera, render) {
  const overlay = document.createElement('div');
  overlay.className = 'world-transition';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;
  document.body.append(overlay);
  let frame = 0;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    overlay.hidden = true;
    overlay.style.opacity = 0;
  }

  function start(target, destination) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      location.assign(destination);
      return;
    }

    const started = performance.now();
    const origin = camera.position.clone();
    const zoom = camera.zoom;
    const duration = 500;
    const x = target.x;
    const y = target.y;
    overlay.hidden = false;

    function advance(time) {
      const elapsed = time - started;
      const progress = MathUtils.smootherstep(elapsed, 0, duration);
      camera.position.x = MathUtils.lerp(origin.x, x, progress);
      camera.position.y = MathUtils.lerp(origin.y, y, progress);
      camera.zoom = MathUtils.lerp(zoom, zoom * 2.85, progress);
      overlay.style.opacity = MathUtils.smoothstep(elapsed, 275, duration);
      render();

      if (elapsed < duration) frame = requestAnimationFrame(advance);
      else frame = requestAnimationFrame(() => location.assign(destination));
    }

    frame = requestAnimationFrame(advance);
  }

  return { start, reset };
}
