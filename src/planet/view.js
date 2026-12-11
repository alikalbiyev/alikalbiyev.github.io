import {
  Box3, CircleGeometry, DirectionalLight, Float32BufferAttribute, HemisphereLight, Mesh, MeshBasicMaterial,
  Scene, Sphere, Vector3, WebGLRenderer,
} from 'three';
import { createWorldAudio } from './audio.js';
import { characterScale, createCharacterBatch, createSurfaceCharacter } from './character/character.js';
import { createPaperClouds } from './environment/clouds.js';
import { createEnvironment } from './environment/environment.js';
import { pond, villageRotation } from './environment/landscape.js';
import { createPlanet } from './environment/terrain.js';
import { createBuildingInteraction } from './interaction/building-interaction.js';
import { bindExploration } from './interaction/exploration.js';
import { createSurfacePicker } from './interaction/terrain-picker.js';
import { createPlanetMovement } from './movement/movement.js';
import { createNavigation } from './movement/navigation.js';
import { createWorldCamera } from './rendering/camera.js';
import { createGlobeVisibility } from './rendering/globe-visibility.js';
import { createGlobeTracking } from './rendering/tracking.js';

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
  // Picking and labels use the same world matrices as the renderer.
  scene.matrixWorldAutoUpdate = false;
  const { camera, setMode, setAspect, updateProjection } = createWorldCamera();

  const daylight = new DirectionalLight('#fff0d4', 2.34);
  daylight.position.set(-3.8, 4.8, 4.2);
  const reflectedLight = new DirectionalLight('#d8ecf0', 0.43);
  reflectedLight.position.set(4, 0.2, 2.4);
  scene.add(daylight, reflectedLight, new HemisphereLight('#f5f5e3', '#9aafa0', 1.65));

  const planet = createPlanet(pond);
  planet.position.y = -0.1;
  planet.quaternion.copy(villageRotation);
  const character = createSurfaceCharacter(planet);
  const environment = createEnvironment(planet.geometry);
  environment.group.traverse(object => {
    object.updateMatrix();
    object.matrixAutoUpdate = false;
  });
  const contactShadow = createContactShadow();
  planet.add(character, environment.group, contactShadow);
  scene.add(planet);
  const characterBatch = createCharacterBatch(character);
  scene.add(characterBatch.mesh);

  // The raised plaza signpost reaches above the globe's usual preview silhouette.
  planet.updateMatrixWorld(true);
  const updateGlobeVisibility = createGlobeVisibility(planet, environment.props);
  const { max: signpostTop } = new Box3().setFromObject(environment.signpost, true);

  // Center a conservative bound on the rotation pivot using the complete modeled world.
  const worldBounds = new Box3().setFromObject(planet).getBoundingSphere(new Sphere());
  const worldReach = worldBounds.radius + worldBounds.center.distanceTo(planet.position);
  const clouds = createPaperClouds(planet.position.z - worldReach - 0.25);
  scene.add(...clouds.map(({ mesh }) => mesh));
  const pickTerrain = createSurfacePicker(planet);
  const buildings = createBuildingInteraction(stage, { planet, character, camera, environment, clouds, pickTerrain });

  let drawingWidth = 0;
  let drawingHeight = 0;
  let drawingRatio = 0;
  const groundUp = new Vector3();
  const shadowUp = new Vector3(0, 1, 0);
  const lastShadowPosition = new Vector3(Infinity, Infinity, Infinity);

  function setCameraMode(active) {
    characterBatch.setActive(active);
    setMode(active);
  }

  function render() {
    updateProjection(planet, signpostTop, clouds);
    if (!lastShadowPosition.equals(character.position)) {
      lastShadowPosition.copy(character.position);
      groundUp.copy(character.position).normalize();
      contactShadow.position.copy(character.position).addScaledVector(groundUp, 0.014 * characterScale);
      contactShadow.quaternion.setFromUnitVectors(shadowUp, groundUp);
    }
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    characterBatch.update();
    updateGlobeVisibility(camera);
    buildings.update();
    renderer.render(scene, camera);
  }

  function resize(renderUnchanged = true) {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;

    const ratio = Math.min(window.devicePixelRatio, 1.75);
    if (width !== drawingWidth || height !== drawingHeight || ratio !== drawingRatio) {
      drawingWidth = width;
      drawingHeight = height;
      drawingRatio = ratio;
      setAspect(width / height);
      renderer.setDrawingBufferSize(width, height, ratio);
    } else if (!renderUnchanged) {
      return;
    }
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
    pickTerrain,
    render, resize, setCameraMode,
  });
  new ResizeObserver(() => resize(false)).observe(canvas);
  canvas.addEventListener('webglcontextrestored', () => {
    drawingWidth = 0;
    resize();
  });
  resize();
  return restored;
}
