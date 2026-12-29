// Random road network on the planet: highways, streets, junctions, crossings, bumps and signals.
import * as THREE from 'three';
import { RADIUS } from './config.js';
import { places } from './places.js';
import { mat, texture } from './materials.js';
import { part, box, cylinder } from './shapes.js';

export const start = new THREE.Vector3(0, 1, 0);
export const directions = []; // where each house stands, filled in once the roads exist
export const gates = []; // the spot on the road in front of each house
const HIGHWAY = 6; // half widths
const STREET = 3.4;
const DRIVE = 1.5; // driveway to a house
const median = (road) => (road.driveway ? 0 : road.highway ? 0.85 : 0.45); // half width of the centre strip
export const PATH = 1.5; // footpath width
const { randFloat, randInt } = THREE.MathUtils;

const angle = (units) => units / RADIUS;
const rotated = (point, axis, radians) => point.clone().applyAxisAngle(axis, radians);

// A road piece is a short great-circle arc from a to b.
function arc(a, b, half, highway = false) {
  const length = a.angleTo(b);
  return { a, b, half, highway, length, cos: Math.cos(length) - 1e-6, normal: new THREE.Vector3().crossVectors(a, b).normalize() };
}
const pointOn = (road, t) => rotated(road.a, road.normal, road.length * t);

const onPlane = new THREE.Vector3();
function toRoad(d, road) {
  onPlane.copy(d).addScaledVector(road.normal, -d.dot(road.normal)).normalize();
  const alongside = onPlane.dot(road.a) >= road.cos && onPlane.dot(road.b) >= road.cos;
  const radians = alongside ? Math.asin(Math.min(1, Math.abs(d.dot(road.normal)))) : Math.acos(Math.min(1, Math.max(d.dot(road.a), d.dot(road.b))));
  return radians * RADIUS - road.half;
}

const spread = (d, others) => Math.min(...others.map((other) => other.angleTo(d))) * RADIUS;

// The river crosses the first highway at right angles; `flow` is the axis of its course.
export const river = {};
const RIVER = 22; // half width of the water
const toRiver = (d) => toRoad(d, river.arc);
function placeRiver(normal, other) {
  const crossing = new THREE.Vector3().crossVectors(normal, other).normalize(); // where the highways meet
  // A spot on the highway whose near bank is a short ride from the start.
  const first = new THREE.Vector3(1, 0, 0).cross(normal).normalize();
  let chosen, gap = Infinity;
  for (let i = 0; i < 360; i++) {
    const centre = rotated(first, normal, (i / 360) * Math.PI * 2);
    if (Math.abs(centre.dot(crossing)) > Math.cos(angle(56))) continue; // no crossroads on the bridge
    const flow = new THREE.Vector3().crossVectors(normal, centre).normalize();
    const water = arc(rotated(centre, flow, -angle(30)), rotated(centre, flow, angle(30)), RIVER);
    const miss = Math.abs(toRoad(start, water) - 14);
    if (miss < gap) [chosen, gap] = [{ centre, flow, arc: water }, miss];
  }
  Object.assign(river, chosen, { road: normal, roadHalf: HIGHWAY });
}

// The stretch of highway taken up by the bridge; nothing else may join it there.
const onBridge = (d) => Math.abs(Math.asin(d.dot(river.road))) * RADIUS < 13 && d.angleTo(river.centre) * RADIUS < 52;

// Streets would rather not wade through the river or cut across the bridge.
function wet(a, b) {
  for (let i = 0; i <= 16; i++) {
    const d = a.clone().lerp(b, i / 16).normalize();
    if (toRiver(d) < 2 || onBridge(d)) return true;
  }
  return false;
}

// One road junction per house: clear of the highways and as far from each other as possible.
function placeNodes(rings) {
  const nodes = [];
  const clear = (d) => rings.every((normal) => Math.abs(Math.asin(d.dot(normal))) * RADIUS > 13) && toRiver(d) > 9 && !onBridge(d);
  while (nodes.length < places.length) {
    let best = null, bestGap = 0;
    for (let i = 0; i < 300; i++) {
      const d = new THREE.Vector3().randomDirection();
      if (!clear(d)) continue;
      const gap = spread(d, [start, ...nodes]);
      if (gap > bestGap) [best, bestGap] = [d, gap];
    }
    if (best) nodes.push(best);
  }
  // Nearest first, so the three profile houses are a short drive from the start.
  return nodes.sort((a, b) => a.angleTo(start) - b.angleTo(start));
}

// Sets each house beside its junction, on the side with the most room, with a short driveway.
function placeHouses(nodes) {
  const driveways = [];
  for (const node of nodes) {
    const tangent = new THREE.Vector3().randomDirection().projectOnPlane(node).normalize();
    let best = null, bestRoom = -Infinity;
    for (let i = 0; i < 24; i++) {
      const d = rotated(node, rotated(tangent, node, (i / 24) * Math.PI * 2), angle(9.5));
      const room = Math.min(toRiver(d) - 2, ...roads.map((road) => toRoad(d, road)), directions.length ? spread(d, directions) - 5 : Infinity);
      if (room > bestRoom) [best, bestRoom] = [d, room];
    }
    directions.push(best);
    gates.push(node);
    const full = arc(node, best, DRIVE);
    driveways.push({ ...arc(node, pointOn(full, 1 - angle(3.6) / full.length), DRIVE), driveway: true });
  }
  roads.push(...driveways);
}

function generate() {
  const roads = [];

  // Two highways, each a full ring around the planet.
  const rings = [];
  while (rings.length < 2) {
    const normal = new THREE.Vector3().randomDirection();
    if (rings.some((other) => Math.abs(other.dot(normal)) > 0.6)) continue;
    rings.push(normal);
  }
  for (const normal of rings) {
    const first = new THREE.Vector3(1, 0, 0).cross(normal).normalize();
    for (let i = 0; i < 6; i++) roads.push(arc(rotated(first, normal, (i * Math.PI) / 3), rotated(first, normal, ((i + 1) * Math.PI) / 3), HIGHWAY, true));
  }

  placeRiver(rings[0], rings[1]);

  // Streets: each junction links to the nearest one already connected, and the start to both highways.
  const nodes = placeNodes(rings);
  const connected = [start];
  const waiting = [...nodes];
  while (waiting.length) {
    let from, to, best = Infinity;
    for (const a of connected) {
      for (const b of waiting) {
        const cost = a.angleTo(b) + (wet(a, b) ? 10 : 0);
        if (cost < best) [from, to, best] = [a, b, cost];
      }
    }
    const pieces = Math.ceil(best / 1.2); // the arc maths needs pieces under 90 degrees
    const full = arc(from, to, STREET);
    for (let i = 0; i < pieces; i++) roads.push(arc(pointOn(full, i / pieces), pointOn(full, (i + 1) / pieces), STREET));
    connected.push(to);
    waiting.splice(waiting.indexOf(to), 1);
  }
  for (const normal of rings) {
    let end = start.clone().projectOnPlane(normal).normalize();
    if (normal === river.road && end.angleTo(river.centre) < angle(58)) {
      // join the highway beyond the bridge's end, on the side nearer to the start
      const way = Math.sign(start.dot(new THREE.Vector3().crossVectors(normal, river.centre))) || 1;
      end = rotated(river.centre, normal, way * angle(58));
    }
    roads.push(arc(start, end, STREET));
  }

  // Random side streets leaving the highways.
  const highways = roads.filter((road) => road.highway);
  for (let tries = 0, made = 0; made < 4 && tries < 500; tries++) {
    const from = highways[randInt(0, highways.length - 1)];
    const a = pointOn(from, Math.random());
    const to = from.normal.clone().multiplyScalar(Math.random() < 0.5 ? 1 : -1);
    const axis = new THREE.Vector3().crossVectors(a, to).normalize().applyAxisAngle(a, randFloat(-0.6, 0.6));
    const road = arc(a, rotated(a, axis, angle(randFloat(22, 48))), STREET);
    if (wet(road.a, road.b)) continue;
    roads.push(road);
    made++;
  }
  return { roads, nodes };
}

const generated = generate();
export const roads = generated.roads;

// Distance in world units from a spot to the nearest road edge (negative = on the road).
export function roadDistance(d) {
  let best = Infinity;
  for (const road of roads) best = Math.min(best, toRoad(d, road));
  return best;
}
roadDistance.river = (d) => toRiver(d); // distance to the river's edge
export const onHighway = (d) => roads.some((road) => road.highway && toRoad(d, road) < 0);
placeHouses(generated.nodes);

function findJunctions() {
  const found = [];
  const line = new THREE.Vector3();
  roads.forEach((first, i) => roads.slice(i + 1).forEach((second) => {
    line.crossVectors(first.normal, second.normal);
    if (line.lengthSq() < 1e-4) return;
    line.normalize();
    for (const d of [line.clone(), line.clone().negate()]) {
      if (toRoad(d, first) > 0.2 - first.half || toRoad(d, second) > 0.2 - second.half) continue;
      if (found.some((j) => j.direction.angleTo(d) * RADIUS < 5)) continue;
      found.push({ direction: d, roads: [first, second], size: Math.max(first.half, second.half) });
    }
  }));
  if (!found.some((j) => j.direction.angleTo(start) * RADIUS < 2)) found.push({ direction: start.clone(), roads: [], size: STREET });
  return found;
}

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export function asphalt(lines) {
  return canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#3b3c40';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 16000; i++) {
      const shade = 35 + Math.random() * 60;
      ctx.fillStyle = `rgb(${shade} ${shade} ${shade + 3})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    for (const [u, color, dashed] of lines) {
      ctx.fillStyle = color;
      ctx.fillRect(u * 512 - 4, 0, 8, dashed ? 260 : 512);
    }
  });
}

export function paving() {
  return canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#8d8781';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 4; row++) {
      for (let col = -1; col < 4; col++) {
        const shade = 165 + Math.random() * 30;
        ctx.fillStyle = `rgb(${shade} ${shade - 6} ${shade - 14})`;
        ctx.fillRect(col * 64 + (row % 2) * 32 + 2, row * 64 + 2, 60, 60);
      }
    }
  });
}

const surfaceMaterial = (map, offset) => new THREE.MeshStandardMaterial({ map, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset });

// A strip draped over the planet along one road.
function ribbon(road, lift, material, { width = road.half * 2, shift = 0, skip } = {}) {
  const along = Math.ceil((road.length * RADIUS) / 0.6);
  const across = Math.ceil(width / 0.6);
  const position = [], uv = [], index = [];
  for (let i = 0; i <= along; i++) {
    const centre = pointOn(road, i / along);
    for (let j = 0; j <= across; j++) {
      const offset = angle((j / across - 0.5) * width + shift);
      const p = centre.clone().multiplyScalar(Math.cos(offset)).addScaledVector(road.normal, -Math.sin(offset)).multiplyScalar(RADIUS + lift);
      position.push(p.x, p.y, p.z);
      uv.push(j / across, (i / along) * road.length * RADIUS / 5);
    }
  }
  for (let i = 0; i < along; i++) {
    if (skip?.(pointOn(road, (i + 0.5) / along))) continue;
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j, b = a + across + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

// Stands an object at a road spot: local x runs across the road, z along it.
function stand(object, centre, normal, across = 0, lift = 0) {
  const up = rotated(centre, new THREE.Vector3().crossVectors(centre, normal).normalize(), angle(across));
  const forward = new THREE.Vector3().crossVectors(normal, up).normalize();
  const side = new THREE.Vector3().crossVectors(up, forward);
  object.position.copy(up).multiplyScalar(RADIUS + lift);
  object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, forward));
  return up;
}

export function buildRoads(scene) {
  const highwayMaterial = surfaceMaterial(asphalt([[0.02, '#e9ecef'], [0.285, '#e9ecef', true], [0.42, '#f5b700'], [0.58, '#f5b700'], [0.715, '#e9ecef', true], [0.98, '#e9ecef']]), 2);
  const streetMaterial = surfaceMaterial(asphalt([[0.035, '#e9ecef'], [0.415, '#f5b700'], [0.585, '#f5b700'], [0.965, '#e9ecef']]), 1);
  roads.forEach((road, i) => scene.add(ribbon(road, (road.highway ? 0.04 : 0.028) + (i % 4) * 0.003, road.highway ? highwayMaterial : streetMaterial)));

  const junctions = findJunctions();
  const plain = surfaceMaterial(asphalt([]), 3);
  for (const { direction, size } of junctions) {
    const cap = new THREE.RingGeometry(0, size * 1.15, 48, 12).rotateX(-Math.PI / 2);
    const vertices = cap.attributes.position;
    const top = RADIUS + 0.056;
    for (let i = 0; i < vertices.count; i++) {
      vertices.setY(i, Math.sqrt(top * top - vertices.getX(i) ** 2 - vertices.getZ(i) ** 2) - top);
    }
    cap.computeVertexNormals();
    const disc = new THREE.Mesh(cap, plain);
    disc.position.copy(direction).multiplyScalar(top);
    disc.quaternion.setFromUnitVectors(start, direction);
    disc.receiveShadow = true;
    scene.add(disc);
  }

  // Footpaths on both sides, broken wherever another road runs through.
  const slabs = paving();
  slabs.repeat.set(1, 3);
  const footpath = new THREE.MeshStandardMaterial({ map: slabs, roughness: 0.9, side: THREE.DoubleSide });
  roads.forEach((road, i) => {
    if (road.driveway) return;
    for (const way of [-1, 1]) {
      const shift = way * (road.half + PATH / 2);
      const skip = (centre) => {
        const spot = rotated(centre, new THREE.Vector3().crossVectors(centre, road.normal).normalize(), angle(shift));
        return roads.some((other) => other !== road && toRoad(spot, other) < PATH / 2)
          || junctions.some((j) => j.direction.angleTo(spot) * RADIUS < j.size * 1.15);
      };
      scene.add(ribbon(road, 0.13 + (i % 4) * 0.002, footpath, { width: PATH, shift, skip }));
    }
  });

  const white = mat(0xf1f3f5, { roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4 });
  function zebra(road, centre) {
    for (let x = -road.half + 0.3; x < road.half - 0.15; x += 0.5) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 1.5, 1, 4).rotateX(-Math.PI / 2), white);
      stand(stripe, centre, road.normal, x, 0.064);
      stripe.receiveShadow = true;
      scene.add(stripe);
    }
  }

  const obstacles = [];
  const signals = [];
  const crossings = []; // where pedestrians walk; offset is the signal timing
  const nearJunction = (d, gap) => toRiver(d) < 14 || junctions.some((j) => j.direction.angleTo(d) * RADIUS < j.size + gap);

  // Signals with a crossing and stop line on both sides of some junctions.
  const busy = junctions.filter((j) => j.roads.length && toRiver(j.direction) > 14 && j.direction.angleTo(start) * RADIUS > 9).sort(() => Math.random() - 0.5).slice(0, 8);
  for (const junction of busy) {
    const road = junction.roads.find((r) => !r.highway) ?? junction.roads[0];
    const other = junction.roads.find((r) => r !== road);
    const axis = road.normal;
    const offset = Math.random() * 16;
    for (const way of [1, -1]) {
      // `way` is the travel direction this light controls.
      const back = (units) => rotated(junction.direction, axis, -way * angle(units));
      const crossing = back(other.half + 1.8);
      const line = back(other.half + 3);
      if (toRoad(line, road) > -road.half + 0.3) continue;
      zebra(road, crossing);
      crossings.push({ point: crossing, normal: axis, half: road.half, offset });
      const stop = new THREE.Mesh(new THREE.PlaneGeometry(road.half, 0.22, 4, 1).rotateX(-Math.PI / 2), white);
      stand(stop, line, axis, way * road.half * 0.5, 0.064);
      scene.add(stop);

      const post = new THREE.Group();
      const iron = mat(0x2b3035, { metalness: 0.7, roughness: 0.4 });
      part(post, cylinder(0.07, 0.09, 2.8), iron, 0, 1.4, 0);
      part(post, box(0.36, 0.95, 0.28), iron, 0, 2.9, 0);
      const lamps = [0xff3b30, 0xffcc00, 0x34c759].map((color, i) => {
        const material = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 0.05 });
        part(post, new THREE.SphereGeometry(0.11, 20, 14), material, 0, 3.2 - i * 0.3, -way * 0.14);
        return material;
      });
      const foot = stand(post, line, axis, way * (road.half + 0.55));
      scene.add(post);
      obstacles.push({ direction: foot, size: 0.3 });
      signals.push({ lamps, offset, point: line, axis, way, half: road.half, state: '' });
    }
  }

  // Crossings without signals.
  const streets = roads.filter((road) => !road.highway && !road.driveway);
  for (let made = 0, tries = 0; made < 8 && tries < 200; tries++) {
    const road = streets[randInt(0, streets.length - 1)];
    const centre = pointOn(road, randFloat(0.2, 0.85));
    if (nearJunction(centre, 4)) continue;
    zebra(road, centre);
    crossings.push({ point: centre, normal: road.normal, half: road.half, offset: null });
    made++;
  }

  // Striped speed bumps.
  const stripes = canvasTexture(256, 8, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#1b1b1b' : '#f5b700';
      ctx.fillRect(i * 32, 0, 32, 8);
    }
  });
  stripes.rotation = Math.PI / 2;
  const rubber = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 });
  const bumps = [];
  for (let tries = 0; bumps.length < 22 && tries < 600; tries++) {
    const road = streets[randInt(0, streets.length - 1)];
    const centre = pointOn(road, randFloat(0.15, 0.9));
    if (nearJunction(centre, 5) || centre.angleTo(start) * RADIUS < 8 || bumps.some((b) => b.point.angleTo(centre) * RADIUS < 8)) continue;
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, road.half * 1.9, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.45, 1), rubber);
    stand(dome, centre, road.normal, 0, 0.05);
    dome.castShadow = dome.receiveShadow = true;
    scene.add(dome);
    bumps.push({ point: centre, along: new THREE.Vector3().crossVectors(road.normal, centre).normalize(), across: road.normal, half: road.half });
  }

  const openings = [...crossings.map((c) => c.point), ...bumps.map((b) => b.point)];
  const open = (spot) => toRiver(spot) < 9 || junctions.some((j) => j.direction.angleTo(spot) * RADIUS < j.size + 2.5) || openings.some((point) => point.angleTo(spot) * RADIUS < 2.2);
  const soil = new THREE.MeshStandardMaterial({ map: texture('dirt'), roughness: 1, side: THREE.DoubleSide });
  soil.map.repeat.set(1, 3);
  const kerb = new THREE.MeshStandardMaterial({ color: 0xd9d4cc, roughness: 0.8, side: THREE.DoubleSide });
  const planting = []; // spots along the medians, for the plants
  for (const road of roads) {
    const half = median(road);
    if (!half) continue;
    scene.add(ribbon(road, 0.17, soil, { width: half * 2, skip: open }));
    for (const way of [-1, 1]) scene.add(ribbon(road, 0.2, kerb, { width: 0.14, shift: way * half, skip: open }));
    const count = Math.floor((road.length * RADIUS) / 1.5);
    for (let i = 0; i < count; i++) {
      const point = pointOn(road, (i + 0.5) / count);
      if (!open(point)) planting.push({ direction: point, highway: road.highway });
    }
  }
  const onMedian = (d) => roads.some((road) => median(road) && toRoad(d, road) + road.half < median(road)) && !open(d);

  const delta = new THREE.Vector3();
  function bumpAt(d) {
    if (onMedian(d)) return 0.12;
    for (const bump of bumps) {
      delta.copy(d).sub(bump.point).multiplyScalar(RADIUS);
      const along = delta.dot(bump.along);
      if (Math.abs(along) < 0.45 && Math.abs(delta.dot(bump.across)) < bump.half && delta.lengthSq() < 9) return 0.16 * (1 - (along / 0.45) ** 2);
    }
    return 0;
  }

  let clock = 0;
  function update(dt) {
    clock += dt;
    for (const signal of signals) {
      const t = (clock + signal.offset) % 16;
      const state = t < 8 ? 'green' : t < 10 ? 'yellow' : 'red';
      if (state === signal.state) continue;
      signal.state = state;
      ['red', 'yellow', 'green'].forEach((name, i) => { signal.lamps[i].emissiveIntensity = name === state ? 2.2 : 0.05; });
    }
  }

  // True when the move from `before` to `after` drives over a stop line on red.
  function ranRed(before, after) {
    return signals.some(({ point, axis, way, half, state }) => {
      if (state !== 'red' || after.angleTo(point) * RADIUS > half + 0.5) return false;
      const forward = new THREE.Vector3().crossVectors(axis, point).multiplyScalar(way);
      return before.dot(forward) < 0 && after.dot(forward) >= 0;
    });
  }

  return { obstacles, bumpAt, update, ranRed, signals, crossings, junctions, planting };
}
