import { Color, Raycaster, Sphere, Vector2, Vector3 } from 'three';
import { landmarks } from './landscape.js';
import { libraryEnvelope } from './library.js';
import { pavilionEnvelope } from './pavilion-site.js';
import { postboxEnvelope } from './postbox-site.js';
import { createSceneryPicker } from './scenery-picker.js';
import { planetRadius, terrainRadiusAt } from './terrain.js';
import { workshopEnvelope } from './workshop-site.js';

function owner(hit) {
  if (hit.object.geometry.userData.walkable) return undefined;
  return hit.object.userData.landmarks?.get(hit.instanceId);
}

const envelopes = { library: libraryEnvelope, workshop: workshopEnvelope, pavilion: pavilionEnvelope, postbox: postboxEnvelope };
const interactionRangeScale = 1.1;

function createLabel(layer, landmark, enter) {
  const note = document.createElement('div');
  note.className = 'building-label';
  note.dataset.building = landmark.id;
  note.hidden = true;

  const title = document.createElement('span');
  title.textContent = landmark.label;
  const button = document.createElement('button');
  const isPostbox = landmark.design === 'postbox';
  button.className = 'building-enter';
  button.type = 'button';
  button.textContent = isPostbox ? 'Open' : 'Enter';
  button.setAttribute('aria-label', isPostbox ? 'Open Contact' : `Enter ${landmark.name}`);
  button.hidden = true;
  button.addEventListener('click', () => enter(landmark.id));
  note.append(title, button);
  layer.append(note);
  return { note, button };
}

export function createBuildingInteraction(stage, { planet, character, camera, environment, clouds, pickTerrain }) {
  const layer = document.createElement('div');
  layer.className = 'building-labels';
  stage.append(layer);

  const raycaster = new Raycaster();
  const objects = [...environment.props, ...clouds.map(({ mesh }) => mesh)];
  character.traverse(part => {
    if (part.isMesh) objects.push(part);
  });
  const scenery = createSceneryPicker(planet, objects);

  const pointer = new Vector2();
  const screen = new Vector3();
  const position = new Vector3();
  const up = new Vector3();
  const view = new Vector3();
  const sphere = new Sphere();
  const tint = new Color();
  const warmPaper = new Color('#fff0c8');
  const playerUp = new Vector3();
  let active = false;
  let hovered = null;
  let onEnter;

  function enter(id) {
    const building = buildings.get(id);
    playerUp.copy(character.position).normalize();
    if (!active || !isNearby(building)) return false;
    onEnter(building.id, position.copy(building.entryTarget ?? building.center).applyMatrix4(planet.matrixWorld));
    return true;
  }

  const buildings = new Map(landmarks.map((landmark) => {
    const ground = terrainRadiusAt(landmark.up);
    const { width, depth, height, entrance, focusHeight = height * 0.43, reachDistance = depth / 2 + 0.32 }
      = envelopes[landmark.design] ?? landmark;
    const building = {
      ...landmark,
      center: landmark.up.clone().multiplyScalar(ground + focusHeight),
      roof: landmark.up.clone().multiplyScalar(ground + height + 0.08),
      reach: Math.cos(reachDistance * interactionRangeScale / planetRadius),
      bounds: Math.hypot(width * 0.64, depth * 0.65, height * 0.62),
      entrance,
      highlighted: false,
      ...createLabel(layer, landmark, enter),
    };
    if (entrance) {
      building.entryTarget = landmark.up.clone().multiplyScalar(ground + entrance.height)
        .addScaledVector(landmark.forward, entrance.depth);
    }
    return [landmark.id, building];
  }));
  const places = [...buildings.values()];

  function isNearby(building) {
    const facing = playerUp.dot(building.up);
    const { entrance } = building;
    if (!entrance) return facing >= building.reach;
    if (facing <= 0) return false;
    const scale = planetRadius / facing;
    const forward = playerUp.dot(building.forward) * scale;
    return forward >= entrance.near && forward <= entrance.far * interactionRangeScale
      && Math.abs(playerUp.dot(building.right) * scale) <= entrance.halfWidth;
  }

  function highlight(building, nearby) {
    if (building.highlighted === nearby) return;
    building.highlighted = nearby;
    const changed = new Set();
    for (const { mesh, index, color } of environment.buildingParts.get(building.id)) {
      tint.copy(color);
      if (nearby) tint.lerp(warmPaper, 0.095);
      mesh.setColorAt(index, tint);
      mesh.instanceColor.addUpdateRange(index * 3, 3);
      changed.add(mesh.instanceColor);
    }
    for (const colors of changed) colors.needsUpdate = true;
  }

  function isOccluded(building, point) {
    pointer.set(screen.x, screen.y);
    raycaster.setFromCamera(pointer, camera);
    raycaster.far = position.copy(point).sub(raycaster.ray.origin).dot(raycaster.ray.direction) - 0.018;
    const hidden = Boolean(pickTerrain(raycaster)) || scenery.isOccluded(raycaster, building.id);
    raycaster.far = Infinity;
    return hidden;
  }

  function update() {
    playerUp.copy(character.position).normalize();
    camera.getWorldDirection(view);
    for (const building of places) {
      const nearby = active && isNearby(building);
      highlight(building, nearby);
      const visible = active && (nearby || hovered === building.id)
        && up.copy(building.up).transformDirection(planet.matrixWorld).dot(view) < -0.035;
      if (!visible) {
        if (!building.note.hidden) building.note.hidden = true;
        continue;
      }

      const point = sphere.center.copy(building.roof).applyMatrix4(planet.matrixWorld);
      screen.copy(point).project(camera);
      const offscreen = Math.abs(screen.x) > 1 || Math.abs(screen.y) > 1 || Math.abs(screen.z) > 1;
      const hidden = offscreen || isOccluded(building, point);
      if (building.note.hidden !== hidden) building.note.hidden = hidden;
      if (hidden) continue;

      if (building.button.hidden === nearby) building.button.hidden = !nearby;
      building.note.style.setProperty('--label-x', `${(screen.x + 1) * 50}%`);
      building.note.style.setProperty('--label-y', `${(1 - screen.y) * 50}%`);
    }
  }

  function pick(canvasPointer) {
    raycaster.setFromCamera(canvasPointer, camera);
    const nearLandmark = places.some((building) => {
      sphere.center.copy(building.center).applyMatrix4(planet.matrixWorld);
      sphere.radius = building.bounds;
      return raycaster.ray.intersectsSphere(sphere);
    });
    if (!nearLandmark) return null;
    const ground = pickTerrain(raycaster);
    const hit = scenery.closest(raycaster, ground?.distance);
    return hit && (!ground || hit.distance < ground.distance) ? owner(hit) ?? null : null;
  }

  function hover(id) {
    if (hovered === id) return false;
    hovered = id;
    return true;
  }

  return {
    update, pick, hover, enter,
    setActive(value) {
      active = value;
      hovered = null;
    },
    setEntryHandler(handler) {
      onEnter = handler;
    },
  };
}
