import { DirectionalLight, HemisphereLight, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { createBuildingInteraction } from './building-interaction.js';
import { createSurfaceCharacter } from './character.js';
import { createPaperClouds } from './clouds.js';
import { bindExploration } from './interaction.js';
import { createEnvironment } from './environment.js';
import { landmarks } from './landscape.js';
import { createPlanetMovement } from './movement.js';
import { createNavigation } from './navigation.js';
import { createPlanet, planetRadius } from './terrain.js';

function mountPlanet(stage, canvas) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.z = 8;

  const daylight = new DirectionalLight('#fff0d5', 2.2);
  daylight.position.set(-3, 4, 4);
  scene.add(daylight, new HemisphereLight('#fdf7e6', '#a7bec9', 1.75));

  const planet = createPlanet();
  planet.position.y = -0.1;
  const character = createSurfaceCharacter(planet);
  const environment = createEnvironment(character.position.clone().normalize());
  planet.add(character, environment.group);
  scene.add(planet);

  const clouds = createPaperClouds();
  scene.add(...clouds.map(({ mesh }) => mesh));
  const buildings = createBuildingInteraction(stage, { planet, character, camera, environment, clouds });

  let aspect = 1;
  const bound = new Vector3();

  function render() {
    const horizontal = Math.max(1, aspect);
    const vertical = Math.max(1, 1 / aspect);
    let halfFrame = planetRadius + 0.68;
    for (const landmark of landmarks) {
      bound.copy(landmark.up).applyQuaternion(planet.quaternion);
      const radius = planetRadius + 0.15 + landmark.height;
      const padding = Math.hypot(landmark.width, landmark.depth) / 2;
      const x = Math.abs(bound.x * radius) + padding * Math.sqrt(Math.max(0, 1 - bound.x ** 2));
      const y = Math.abs(bound.y * radius + planet.position.y) + padding * Math.sqrt(Math.max(0, 1 - bound.y ** 2));
      halfFrame = Math.max(halfFrame, (x + 0.11) / horizontal, (y + 0.11) / vertical);
    }
    const viewWidth = halfFrame * 2 * horizontal;
    const viewHeight = halfFrame * 2 * vertical;
    camera.left = -viewWidth / 2;
    camera.right = viewWidth / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();

    for (const { mesh, x, y } of clouds) {
      mesh.position.set(x * viewWidth, y * viewHeight, -1.5);
    }

    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    buildings.update();
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;

    aspect = width / height;
    renderer.setDrawingBufferSize(width, height, Math.min(window.devicePixelRatio, 1.75));
    render();
  }

  const navigation = createNavigation(planet.geometry, environment.blockers);
  const movement = createPlanetMovement(planet, character, navigation);
  bindExploration(stage.closest('.home'), { canvas, camera, planet, character, buildings, movement, render, resize });
  new ResizeObserver(resize).observe(stage);
  canvas.addEventListener('webglcontextrestored', resize);
}

const stage = document.querySelector('.planet-stage');
const canvas = stage.querySelector('canvas');

try {
  mountPlanet(stage, canvas);
} catch (error) {
  canvas.hidden = true;
  stage.querySelector('.planet-fallback').hidden = false;
  console.warn('Could not initialize the planet preview.', error);
}
