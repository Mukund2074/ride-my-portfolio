import * as THREE from 'three';
import { places } from './places.js';
import { makeSign, merged } from './signs.js';
import { makeBadge } from './icons.js';
import { texture, mat } from './materials.js';
import { makeHouse, makePine, makeBroadleaf, makeBush, makeRock, makeLamp, makeCloud } from './models.js';
import { RADIUS } from './config.js';
import { buildTraffic } from './traffic.js';
import { buildBridge } from './bridge.js';
import { makeOffices } from './city.js';
import { start, directions, gates, roads, river, roadDistance, buildRoads } from './roads.js';

export const WATER = -0.85;
const UP = new THREE.Vector3(0, 1, 0);
const { smoothstep } = THREE.MathUtils;

// Height you stand on: roads stay level, carrying straight over the river.
export function heightAt(d) {
  return roadDistance(d) < 1.6 ? 0 : terrainAt(d);
}

// Ground height above the base sphere. Flat along roads and around the houses, carved for the river.
function terrainAt(d) {
  const x = d.x * RADIUS, y = d.y * RADIUS, z = d.z * RADIUS;
  const hills = 0.8 * (Math.sin(x * 0.16 + 1) + Math.sin(y * 0.21 + 2) + Math.sin(z * 0.18 + 4));
  const bumps = 0.3 * Math.sin(x * 0.6) * Math.sin(y * 0.55) * Math.sin(z * 0.65);
  let flat = smoothstep(roadDistance(d), 1.7, 7);
  for (const house of directions) flat *= smoothstep(d.angleTo(house) * RADIUS, 4, 10);
  const banks = 1 - smoothstep(roadDistance.river(d), -1, 3);
  return THREE.MathUtils.lerp((hills + bumps) * flat, -2.8, banks);
}

function makeGround() {
  const geometry = new THREE.SphereGeometry(RADIUS, 420, 280);
  const position = geometry.attributes.position;
  const blend = new Float32Array(position.count * 2); // road, shore
  const tint = new Float32Array(position.count * 3);
  const v = new THREE.Vector3();
  const color = new THREE.Color();
  const lush = new THREE.Color(0.75, 1.25, 0.55);
  const dry = new THREE.Color(1.35, 1.25, 0.7);
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const patch = Math.sin(v.x * 0.23) * Math.sin(v.y * 0.27 + 2) * Math.sin(v.z * 0.19 + 4);
    v.normalize();
    const height = terrainAt(v);
    const wobble = 0.25 * Math.sin(v.x * 260) * Math.sin(v.y * 240) * Math.sin(v.z * 250);
    blend[i * 2] = 1 - smoothstep(roadDistance(v) + wobble, 0.15, 0.9); // gravel shoulder
    blend[i * 2 + 1] = 1 - smoothstep(height, WATER, WATER + 0.55);
    color.lerpColors(lush, dry, THREE.MathUtils.clamp(0.4 + patch * 1.4, 0, 1)).toArray(tint, i * 3);
    v.multiplyScalar(RADIUS + height);
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  geometry.setAttribute('blend', new THREE.BufferAttribute(blend, 2));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const maps = { grassMap: { value: texture('grass') }, dirtMap: { value: texture('dirt') } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, maps);
    shader.vertexShader = 'attribute vec2 blend;\nvarying vec2 vBlend;\nvarying vec3 vSpot;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlend = blend;\nvSpot = position;');
    // Project each texture from three sides so it never stretches on the sphere.
    shader.fragmentShader = `uniform sampler2D grassMap;
uniform sampler2D dirtMap;
varying vec2 vBlend;
varying vec3 vSpot;
vec3 triplanar(sampler2D map, float scale) {
  vec3 w = pow(abs(normalize(vSpot)), vec3(4.0));
  w /= w.x + w.y + w.z;
  return texture2D(map, vSpot.yz * scale).rgb * w.x + texture2D(map, vSpot.xz * scale).rgb * w.y + texture2D(map, vSpot.xy * scale).rgb * w.z;
}
` + shader.fragmentShader.replace('#include <color_fragment>', `
vec3 grass = mix(triplanar(grassMap, 0.16), triplanar(grassMap, 0.035), 0.4) * vColor.rgb * 1.25;
vec3 dirt = triplanar(dirtMap, 0.28) * vec3(1.7, 1.45, 1.2);
vec3 sand = triplanar(dirtMap, 0.5) * vec3(3.2, 2.7, 1.8);
diffuseColor.rgb *= mix(mix(grass, sand, vBlend.y), dirt, vBlend.x);`)
      .replace('#include <normal_fragment_maps>', `
// Relief taken from the brightness of the photo textures.
float relief = dot(mix(triplanar(grassMap, 0.16), triplanar(dirtMap, 0.28), vBlend.x), vec3(0.333)) * 0.09;
vec3 sigmaX = dFdx(-vViewPosition), sigmaY = dFdy(-vViewPosition);
vec3 r1 = cross(sigmaY, normal), r2 = cross(normal, sigmaX);
float det = dot(sigmaX, r1);
normal = normalize(abs(det) * normal - sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2));`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

function makeWater(time) {
  const material = new THREE.MeshStandardMaterial({ color: 0x1c5d82, roughness: 0.06, metalness: 0.5, transparent: true, opacity: 0.85 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = 'varying vec3 vSpot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;');
    shader.fragmentShader = 'uniform float time;\nvarying vec3 vSpot;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
normal = normalize(normal + 0.09 * vec3(sin(vSpot.x * 3.1 + time * 1.7) + sin(vSpot.z * 5.3 - time), sin(vSpot.y * 3.7 + time * 1.3), sin(vSpot.z * 2.9 - time * 1.5) + sin(vSpot.x * 4.7 + time)));`);
  };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(RADIUS + WATER, 200, 140), material);
  mesh.receiveShadow = true;
  return mesh;
}

function surface(direction, sink = 0.05) {
  return direction.clone().multiplyScalar(RADIUS + heightAt(direction) - sink);
}

// Region centres spread evenly over the planet.
const regions = Array.from({ length: 40 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 40;
  const a = i * 2.39996;
  return new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
});
const chunks = []; // { mesh, centre, reach }
function cull(up) {
  for (const { mesh, centre, reach } of chunks) mesh.visible = up.angleTo(centre) < 0.9 + reach;
}

// Draws one template many times with a single call per mesh and region.
function instances(scene, template, spots, { minScale = 0.8, maxScale = 1.25, shadow = true } = {}) {
  const dummy = new THREE.Object3D();
  const spin = new THREE.Quaternion();
  const transforms = spots.map((direction) => {
    dummy.position.copy(surface(direction));
    dummy.quaternion.setFromUnitVectors(UP, direction).multiply(spin.setFromAxisAngle(UP, Math.random() * 7));
    dummy.scale.setScalar(THREE.MathUtils.randFloat(minScale, maxScale));
    dummy.updateMatrix();
    return dummy.matrix.clone();
  });
  const placed = spots.map((direction, i) => ({ direction, scale: new THREE.Vector3().setFromMatrixScale(transforms[i]).x }));
  template.updateMatrixWorld(true);
  const matrix = new THREE.Matrix4();
  const groups = regions.map(() => []);
  spots.forEach((direction, i) => {
    let nearest = 0;
    regions.forEach((region, k) => { if (direction.dot(region) > direction.dot(regions[nearest])) nearest = k; });
    groups[nearest].push(i);
  });
  groups.forEach((members, k) => {
    if (!members.length) return;
    const reach = Math.max(...members.map((i) => regions[k].angleTo(spots[i])));
    template.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const copies = new THREE.InstancedMesh(mesh.geometry, mesh.material, members.length);
      members.forEach((i, n) => copies.setMatrixAt(n, matrix.multiplyMatrices(transforms[i], mesh.matrixWorld)));
      copies.castShadow = shadow;
      copies.receiveShadow = true;
      scene.add(copies);
      chunks.push({ mesh: copies, centre: regions[k], reach });
    });
  });
  return placed;
}

const offices = []; // where the towers stand, so nothing grows inside them

// Random dry spot away from the roads, the start and the houses.
function openSpot(margin, near = 6) {
  for (;;) {
    const d = new THREE.Vector3().randomDirection();
    const clear = [start, ...directions].every((other) => other.angleTo(d) * RADIUS > near) && roadDistance.river(d) > 3.5
      && offices.every((office) => office.distanceToSquared(d) * RADIUS * RADIUS > 7);
    if (clear && roadDistance(d) > margin && heightAt(d) > WATER + 0.3) return d;
  }
}
const spots = (total, margin, near) => Array.from({ length: total }, () => openSpot(margin, near));

function grassTuft() {
  const position = [];
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * 7, r = Math.random() * 0.16, h = 0.18 + Math.random() * 0.2, lean = 0.12;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.02;
    const left = [x - w, 0, z], right = [x + w, 0, z], tip = [x + Math.cos(a) * lean, h, z + Math.sin(a) * lean];
    position.push(...left, ...right, ...tip, ...right, ...left, ...tip); // both faces
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

export function buildWorld(scene, lowPower) {
  const time = { value: 0 };
  scene.add(makeGround(), makeWater(time));
  const network = buildRoads(scene);
  const sail = buildBridge(scene);
  const traffic = buildTraffic(scene, network, lowPower, heightAt, WATER);

  const obstacles = [...network.obstacles]; // { direction, size }
  const block = (list, size) => list.forEach((direction) => obstacles.push({ direction, size }));

  const badges = [];
  const houses = places.map((place, i) => {
    const direction = directions[i];
    const house = merged(makeHouse(place.color));
    house.position.copy(surface(direction));
    // Turn the front door towards the road.
    const front = gates[i].clone().sub(direction).projectOnPlane(direction).normalize();
    house.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(direction, front), direction, front));
    const sign = makeSign(place);
    sign.position.copy(direction).multiplyScalar(RADIUS + heightAt(direction) + 4.3);
    // The badge floats above the name, in its own frame so it can spin and bob.
    const stand = new THREE.Group();
    stand.position.copy(direction).multiplyScalar(RADIUS + heightAt(direction));
    stand.quaternion.setFromUnitVectors(UP, direction);
    const badge = makeBadge(place);
    stand.add(badge);
    badge.scale.setScalar(0.8);
    badges.push(badge);
    scene.add(stand);
    chunks.push({ mesh: stand, centre: direction, reach: 0.1 });
    const beacon = new THREE.Mesh(
      new THREE.RingGeometry(3.95, 4.15, 96).rotateX(-Math.PI / 2).translate(0, 0.14, 0),
      new THREE.MeshBasicMaterial({ color: place.color, transparent: true, opacity: 0.7, depthWrite: false }),
    );
    beacon.position.copy(house.position);
    beacon.quaternion.copy(house.quaternion);
    scene.add(house, sign, beacon);
    for (const mesh of [house, sign]) chunks.push({ mesh, centre: direction, reach: 0.1 });
    block([direction], 2.8);
    return { place, direction, beacon, visited: false, inside: false };
  });

  // The business district: towers wherever there is room, never two on one plot.
  const towers = makeOffices();
  for (let tries = 0; offices.length < (lowPower ? 80 : 140) && tries < 4000; tries++) {
    const d = openSpot(4, 11);
    if (roadDistance.river(d) > 5 && offices.every((other) => other.angleTo(d) * RADIUS > 4.8)) offices.push(d);
  }
  towers.forEach((tower, k) => instances(scene, tower, offices.filter((_, i) => i % towers.length === k), { minScale: 0.75, maxScale: 1.15 }));
  block(offices, 2);

  const pines = spots(260, 2.8, 10);
  instances(scene, makePine(), pines, { minScale: 0.7, maxScale: 1.35 });
  block(pines, 0.6);
  for (const color of [0x6a9a2c, 0x8aa82e, 0xc98a2b]) {
    const trees = spots(70, 2.8, 10);
    instances(scene, makeBroadleaf(color), trees);
    block(trees, 0.6);
  }
  instances(scene, makeBush(), spots(320, 2), { minScale: 0.6, maxScale: 1.4 });
  // Big rocks block the way. Small ones, many of them on the roads, can be ridden over.
  const boulders = instances(scene, makeRock(), spots(110, 2.6), { minScale: 0.9, maxScale: 1.7 });
  boulders.forEach(({ direction, scale }) => obstacles.push({ direction, size: 0.42 * scale }));
  const bumps = instances(scene, makeRock(), spots(420, 1.9), { minScale: 0.22, maxScale: 0.5 })
    .map(({ direction, scale }) => ({ direction, radius: 0.55 * scale + 0.12, height: 0.34 * scale }));

  const lamps = roads.filter((road) => !road.driveway).flatMap((road) => {
    const count = Math.floor((road.length * RADIUS) / 13);
    return Array.from({ length: count }, (_, i) => start.clone().copy(road.a)
      .applyAxisAngle(road.normal, (road.length * (i + 0.5)) / count)
      .addScaledVector(road.normal, (i % 2 ? 1 : -1) * (road.half + 1.6) / RADIUS)
      .normalize());
  }).filter((d) => roadDistance(d) > 0.5 && roadDistance.river(d) > 4 && directions.every((house) => house.angleTo(d) * RADIUS > 4.5));
  instances(scene, makeLamp(), lamps, { minScale: 1, maxScale: 1 });
  block(lamps, 0.45);

  const tuft = grassTuft();
  const grass = mat(0x86a93a, { roughness: 1 }).clone();
  grass.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = 'uniform float time;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
transformed.x += sin(time * 2.0 + instanceMatrix[3].x + instanceMatrix[3].z) * transformed.y * 0.25;`);
  };
  const single = (geometry, material) => new THREE.Mesh(geometry, material);
  instances(scene, single(tuft, grass), spots(lowPower ? 9000 : 26000, 1.8, 4), { minScale: 0.6, maxScale: 1.6, shadow: false });
  for (const color of [0xffffff, 0xffd43b, 0xff8787, 0xb197fc]) {
    const flower = single(new THREE.IcosahedronGeometry(0.06, 2).translate(0, 0.28, 0), mat(color, { emissive: color, emissiveIntensity: 0.15 }));
    instances(scene, flower, spots(lowPower ? 150 : 400, 1.8), { shadow: false });
  }

  // Plants along the medians: shrubs and flowers, with a small ornamental tree now and then.
  const plant = (filter) => network.planting.filter(filter).map((spot) => spot.direction);
  instances(scene, makeBush(), plant((_, i) => i % 4 !== 0), { minScale: 0.45, maxScale: 0.65, shadow: false });
  instances(scene, makePine(), plant((spot, i) => spot.highway && i % 8 === 0), { minScale: 0.4, maxScale: 0.55 });
  instances(scene, makeBroadleaf(0xd6336c), plant((spot, i) => !spot.highway && i % 12 === 0), { minScale: 0.35, maxScale: 0.45 });
  for (const color of [0xff6b6b, 0xffd43b, 0xf783ac]) {
    const bed = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const bloom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 2), mat(color, { emissive: color, emissiveIntensity: 0.25 }));
      bloom.position.set(Math.random() * 0.6 - 0.3, 0.3 + Math.random() * 0.08, Math.random() * 0.6 - 0.3);
      bed.add(bloom);
    }
    instances(scene, merged(bed), plant((_, i) => i % 12 === [0xff6b6b, 0xffd43b, 0xf783ac].indexOf(color) * 4), { shadow: false });
  }

  const clouds = Array.from({ length: 16 }, () => {
    const pivot = new THREE.Group();
    const cloud = makeCloud();
    const direction = new THREE.Vector3().randomDirection();
    cloud.position.copy(direction).multiplyScalar(RADIUS + 14 + Math.random() * 6);
    cloud.quaternion.setFromUnitVectors(UP, direction);
    pivot.add(cloud);
    scene.add(pivot);
    return pivot;
  });

  function animate(dt, player, event) {
    network.update(dt);
    sail(dt);
    traffic.update(dt, player, event);
    cull(player);
    time.value += dt;
    badges.forEach((badge, i) => {
      badge.rotation.y = time.value * 1.1 + i;
      badge.position.y = 5.9 + Math.sin(time.value * 2 + i) * 0.22;
    });
    clouds.forEach((cloud, i) => cloud.rotateY(dt * (0.008 + (i % 3) * 0.004)));
  }

  // Extra height under a wheel from any small rock there.
  function bumpAt(d) {
    let height = network.bumpAt(d);
    for (const bump of bumps) {
      const distance = d.distanceToSquared(bump.direction) * RADIUS * RADIUS;
      if (distance < bump.radius ** 2) height = Math.max(height, bump.height * (1 - distance / bump.radius ** 2));
    }
    return height;
  }

  return { houses, obstacles, animate, bumpAt, ranRed: network.ranRed, hitsTraffic: traffic.blocks, bumpPerson: traffic.bump };
}
