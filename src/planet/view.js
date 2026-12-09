import { DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { createSurfaceCharacter } from './character.js';
import { createPaperClouds } from './clouds.js';
import { bindExploration } from './interaction.js';
import { createPlanetMovement } from './movement.js';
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
  planet.add(character);
  scene.add(planet);

  const clouds = createPaperClouds();
  scene.add(...clouds.map(({ mesh }) => mesh));

  function render() {
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;

    const frameSize = planetRadius * 2 + 1.03;
    const aspect = width / height;
    const viewWidth = frameSize * Math.max(1, aspect);
    const viewHeight = frameSize * Math.max(1, 1 / aspect);
    camera.left = -viewWidth / 2;
    camera.right = viewWidth / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();

    for (const { mesh, x, y } of clouds) {
      mesh.position.set(x * viewWidth, y * viewHeight, -1.5);
    }

    renderer.setDrawingBufferSize(width, height, Math.min(window.devicePixelRatio, 1.75));
    render();
  }

  const movement = createPlanetMovement(planet, character);
  bindExploration(stage.closest('.home'), { canvas, camera, planet, movement, render, resize });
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
