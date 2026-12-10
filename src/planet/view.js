import {
  Box3, CircleGeometry, DirectionalLight, Float32BufferAttribute, HemisphereLight, Mesh, MeshBasicMaterial,
  OrthographicCamera, Scene, Sphere, Vector3, WebGLRenderer,
} from 'three';
import { createWorldAudio } from './audio.js';
import { createBuildingInteraction } from './building-interaction.js';
import { characterScale, createSurfaceCharacter } from './character.js';
import { createPaperClouds } from './clouds.js';
import { bindExploration } from './interaction.js';
import { createEnvironment } from './environment.js';
import { landmarks, villageRotation } from './landscape.js';
import { createPlanetMovement } from './movement.js';
import { createNavigation } from './navigation.js';
import { createPlanet, planetRadius } from './terrain.js';
import { createGlobeTracking } from './tracking.js';

const explorationCameraHeight = 1.23;

function createContactShadow() {
  const geometry = new CircleGeometry(0.184 * characterScale, 24).rotateX(-Math.PI / 2);
  const colors = Array.from({ length: geometry.attributes.position.count }, (_, index) =>
    [0.13, 0.19, 0.10, index === 0 ? 0.34 : 0]).flat();
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
}

export function mountPlanet(stage) {
  const canvas = stage.querySelector('canvas');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.z = 8;

  const daylight = new DirectionalLight('#fff0d4', 2.34);
  daylight.position.set(-3.8, 4.8, 4.2);
  const reflectedLight = new DirectionalLight('#d8ecf0', 0.43);
  reflectedLight.position.set(4, 0.2, 2.4);
  scene.add(daylight, reflectedLight, new HemisphereLight('#f5f5e3', '#9aafa0', 1.65));

  const planet = createPlanet();
  planet.position.y = -0.1;
  planet.quaternion.copy(villageRotation);
  const character = createSurfaceCharacter(planet);
  const environment = createEnvironment(planet.geometry);
  const contactShadow = createContactShadow();
  planet.add(character, environment.group, contactShadow);
  scene.add(planet);

  // The raised plaza signpost reaches above the globe's usual preview silhouette.
  planet.updateMatrixWorld(true);
  const { max: signpostTop } = new Box3().setFromObject(environment.signpost, true);

  // Center a conservative bound on the rotation pivot using the complete modeled world.
  const worldBounds = new Box3().setFromObject(planet).getBoundingSphere(new Sphere());
  const worldReach = worldBounds.radius + worldBounds.center.distanceTo(planet.position);
  const clouds = createPaperClouds(planet.position.z - worldReach - 0.25);
  scene.add(...clouds.map(({ mesh }) => mesh));
  const buildings = createBuildingInteraction(stage, { planet, character, camera, environment, clouds });

  let aspect = 1;
  let exploring = false;
  const bound = new Vector3();
  const groundUp = new Vector3();
  const shadowUp = new Vector3(0, 1, 0);

  function setCameraMode(active) {
    exploring = active;
    camera.position.set(0, active ? explorationCameraHeight : 0, 8);
    camera.quaternion.identity();
    camera.zoom = 1;
  }

  function render() {
    const horizontal = Math.max(1, aspect);
    const vertical = Math.max(1, 1 / aspect);
    let halfFrame = 1.93;
    if (!exploring) {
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
    camera.updateProjectionMatrix();

    for (const { mesh, x, y, skyY } of clouds) {
      mesh.position.x = x * viewWidth;
      mesh.position.y = exploring ? explorationCameraHeight + skyY * viewHeight : y * viewHeight;
    }

    groundUp.copy(character.position).normalize();
    contactShadow.position.copy(character.position).addScaledVector(groundUp, 0.014 * characterScale);
    contactShadow.quaternion.setFromUnitVectors(shadowUp, groundUp);
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    buildings.update();
    renderer.render(scene, camera);
  }

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;

    aspect = width / height;
    renderer.setDrawingBufferSize(width, height, Math.min(window.devicePixelRatio, 1.75));
    render();
  }

  const navigation = createNavigation(planet.geometry, environment.blockers, { decorativeCollisions: false });
  const home = stage.closest('.home');
  const soundToggle = home.querySelector('.sound-toggle');
  document.querySelector('.site-header').append(soundToggle);
  const audio = createWorldAudio(soundToggle);
  const movement = createPlanetMovement(planet, character, navigation, {
    onFootfall: audio.footfall, onMovementStop: audio.stopFootsteps,
  });
  const tracking = createGlobeTracking(planet, character);
  const restored = bindExploration(home, {
    canvas, camera, planet, character, buildings, movement, tracking, audio, walkSurfaces: environment.walkSurfaces,
    render, resize, setCameraMode,
  });
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener('webglcontextrestored', resize);
  resize();
  return restored;
}
