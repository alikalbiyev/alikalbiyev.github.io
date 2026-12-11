import { OrthographicCamera, Vector3 } from 'three';
import { landmarks } from '../environment/landscape.js';
import { planetRadius } from '../environment/terrain.js';

const explorationCameraHeight = 1.23;

export function createWorldCamera() {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.z = 8;

  const bound = new Vector3();
  let aspect = 1;
  let exploring = false;
  let framingDirty = true;
  let projectedZoom = camera.zoom;

  function setMode(active) {
    exploring = active;
    framingDirty = true;
    camera.position.set(0, active ? explorationCameraHeight : 0, 8);
    camera.quaternion.identity();
    camera.zoom = 1;
  }

  function setAspect(ratio) {
    aspect = ratio;
    framingDirty = true;
  }

  function updateFraming(planet, signpostTop, clouds) {
    const horizontal = Math.max(1, aspect);
    const vertical = Math.max(1, 1 / aspect);
    let halfFrame = 1.93;
    if (!exploring) {
      // Keep the signpost and rooflines inside the full-globe preview on narrow screens.
      halfFrame = Math.max(planetRadius + 0.75, (signpostTop.y + 0.11) / vertical);
      for (const landmark of landmarks) {
        bound.copy(landmark.up).applyQuaternion(planet.quaternion);
        const radius = planetRadius + 0.15 + landmark.height;
        const padding = Math.hypot(landmark.width, landmark.depth) / 2;
        const x = Math.abs(bound.x * radius) + padding * Math.sqrt(Math.max(0, 1 - bound.x ** 2));
        const y = Math.abs(bound.y * radius + planet.position.y) + padding * Math.sqrt(Math.max(0, 1 - bound.y ** 2));
        halfFrame = Math.max(halfFrame, (x + 0.11) / horizontal, (y + 0.11) / vertical);
      }
    }
    const viewWidth = halfFrame * 2 * horizontal;
    const viewHeight = halfFrame * 2 * vertical;
    camera.left = -viewWidth / 2;
    camera.right = viewWidth / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    for (const { mesh, x, y, skyY } of clouds) {
      mesh.position.x = x * viewWidth;
      mesh.position.y = exploring ? explorationCameraHeight + skyY * viewHeight : y * viewHeight;
    }
    framingDirty = false;
  }

  function updateProjection(planet, signpostTop, clouds) {
    // The entrance transition also updates zoom directly.
    if (!framingDirty && camera.zoom === projectedZoom) return;
    if (framingDirty) updateFraming(planet, signpostTop, clouds);
    camera.updateProjectionMatrix();
    projectedZoom = camera.zoom;
  }

  return { camera, setMode, setAspect, updateProjection };
}
