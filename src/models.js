import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, bark, stone, chrome } from './materials.js';
import { part, box, ball, cylinder, torus } from './shapes.js';

export function makeHouse(color) {
  const g = new THREE.Group();
  const wood = mat(0x6b4226, { roughness: 0.7 });
  const glass = mat(0xffe8a1, { emissive: 0xffa31a, emissiveIntensity: 1.1 });
  const roof = mat(color, { roughness: 0.6 });
  part(g, box(2.9, 0.45, 2.9), stone, 0, 0.12, 0);
  part(g, box(2.4, 1.7, 2.4), 0xd9c4a0, 0, 1.2, 0);
  for (const x of [-1.21, 1.21]) for (const z of [-1.21, 1.21]) part(g, box(0.12, 1.7, 0.12), wood, x, 1.2, z); // beams
  const gable = new THREE.Shape([new THREE.Vector2(-1.2, 0), new THREE.Vector2(1.2, 0), new THREE.Vector2(0, 1.2)]);
  part(g, new THREE.ExtrudeGeometry(gable, { depth: 2.4, bevelEnabled: false }).translate(0, 0, -1.2), 0xd9c4a0, 0, 2.05, 0);
  for (const s of [-1, 1]) {
    for (let row = 0; row < 8; row++) {
      const t = row / 7;
      const tile = part(g, box(0.3, 0.07, 2.85), roof, s * (1.45 - t * 1.4), 1.92 + t * 1.4, 0);
      tile.rotation.z = -s * 0.67;
    }
  }
  part(g, cylinder(0.08, 0.08, 2.9).rotateX(Math.PI / 2), wood, 0, 3.38, 0);
  part(g, box(0.34, 1.1, 0.34), stone, 0.65, 3, -0.5);
  part(g, box(0.44, 0.1, 0.44), wood, 0.65, 3.57, -0.5);
  part(g, box(0.7, 1.15, 0.08), wood, 0, 0.92, 1.22);
  for (const x of [-0.2, 0, 0.2]) part(g, box(0.015, 1.1, 0.02), 0x3d2616, x, 0.92, 1.27);
  part(g, ball(0.045), chrome, 0.24, 0.9, 1.3);
  part(g, box(1, 0.12, 0.5), stone, 0, 0.24, 1.55);
  part(g, ball(0.09), glass, 0.55, 1.6, 1.3);
  for (const [x, z, turn] of [[-0.75, 1.22, 0], [0.75, 1.22, 0], [1.22, 0.5, Math.PI / 2], [1.22, -0.5, Math.PI / 2], [-1.22, 0.5, Math.PI / 2], [-1.22, -0.5, Math.PI / 2], [0, -1.22, 0]]) {
    const window = new THREE.Group();
    part(window, box(0.52, 0.56, 0.07), wood);
    part(window, box(0.4, 0.44, 0.1), glass);
    part(window, box(0.035, 0.44, 0.12), wood);
    part(window, box(0.4, 0.035, 0.12), wood);
    part(window, box(0.6, 0.07, 0.2), wood, 0, -0.3, 0);
    window.position.set(x, 1.3, z);
    window.rotation.y = turn;
    g.add(window);
  }
  // picket fence, open at the front
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    if (Math.cos(a) > 0.85) continue;
    part(g, box(0.09, 0.55, 0.05), 0xe9ecef, Math.sin(a) * 2.5, 0.28, Math.cos(a) * 2.5).rotation.y = a;
    part(g, box(0.34, 0.06, 0.03), 0xdee2e6, Math.sin(a + 0.065) * 2.5, 0.38, Math.cos(a + 0.065) * 2.5).rotation.y = a + 0.065;
  }
  return g;
}

// Lumpy shape: nudge every vertex in or out. Seeded by position, so seams stay closed.
function lumpy(geometry, amount) {
  const p = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + amount * Math.sin(v.x * 9) * Math.sin(v.y * 11 + 1) * Math.sin(v.z * 8 + 2));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Many small leaves merged into one geometry. `spot` returns where each one grows.
function foliage(count, size, spot) {
  // A pointed leaf, folded slightly along the middle.
  const leaf = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0.45, -0.4, 0.1, 0.45, 0.35, 0.1, 0, 1, 0, -0.45, 0.35, 0.1, -0.45, -0.4, 0.1], 3));
  leaf.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
  const dummy = new THREE.Object3D();
  return mergeGeometries(Array.from({ length: count }, () => {
    dummy.position.copy(spot());
    dummy.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    dummy.scale.setScalar(size * (0.7 + Math.random() * 0.6));
    dummy.updateMatrix();
    const g = leaf.clone().applyMatrix4(dummy.matrix);
    // Light the leaves as if they were one rounded crown.
    const n = dummy.position.clone().normalize();
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill(n).flatMap((v) => v.toArray()), 3));
    return g;
  }));
}

const leaves = (color) => mat(color, { side: THREE.DoubleSide, roughness: 0.75 });
// Phones get lighter trees.
const detail = matchMedia('(pointer: coarse)').matches ? 0.6 : 1;
const trunk = lumpy(new THREE.CylinderGeometry(0.14, 0.3, 1.6, 40, 20), 0.06);
const branch = new THREE.CylinderGeometry(0.035, 0.09, 0.9, 20, 6);
const broad = foliage(Math.round(1700 * detail), 0.105, () => new THREE.Vector3().randomDirection().multiplyScalar(0.6 + Math.random() * 0.4));
const pine = foliage(Math.round(3200 * detail), 0.088, () => {
  const h = Math.random();
  const tier = 1 - ((h * 5) % 1) * 0.45;
  const r = (1 - h) * 1.05 * tier * (0.6 + Math.random() * 0.4) + 0.05;
  const a = Math.random() * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a) * r, h * 2.6, Math.sin(a) * r);
});

export function makePine() {
  const g = new THREE.Group();
  part(g, trunk, bark, 0, 0.8, 0);
  part(g, pine, leaves(0x3f7d3a), 0, 1.1, 0);
  return g;
}

export function makeBroadleaf(color) {
  const g = new THREE.Group();
  part(g, trunk, bark, 0, 0.8, 0);
  part(g, branch, bark, 0.3, 1.75, 0).rotation.z = -0.7;
  part(g, branch, bark, -0.28, 1.6, 0.1).rotation.z = 0.8;
  part(g, branch, bark, 0.05, 1.8, -0.3).rotation.x = -0.7;
  part(g, branch, bark, 0, 1.7, 0.3).rotation.x = 0.75;
  part(g, broad, leaves(color), 0, 2.35, 0);
  part(g, broad, leaves(color), 0.65, 1.95, 0.15).scale.setScalar(0.65);
  part(g, broad, leaves(color), -0.6, 1.9, -0.25).scale.setScalar(0.7);
  return g;
}

export function makeBush() {
  const g = new THREE.Group();
  part(g, broad, leaves(0x55822b), 0, 0.3, 0).scale.set(0.55, 0.42, 0.55);
  return g;
}

export function makeRock() {
  const g = new THREE.Group();
  part(g, lumpy(new THREE.IcosahedronGeometry(0.45, 6), 0.4), stone, 0, 0.1, 0).scale.set(1, 0.65, 0.8);
  return g;
}

export function makeLamp() {
  const g = new THREE.Group();
  const iron = mat(0x2b3035, { metalness: 0.8, roughness: 0.45 });
  part(g, cylinder(0.13, 0.17, 0.2), stone, 0, 0.1, 0);
  part(g, cylinder(0.05, 0.08, 2.1), iron, 0, 1.15, 0);
  part(g, torus(0.08, 0.025).rotateX(Math.PI / 2), iron, 0, 2.15, 0);
  part(g, cylinder(0.16, 0.1, 0.3), mat(0xfff3bf, { emissive: 0xffc53d, emissiveIntensity: 3 }), 0, 2.35, 0);
  part(g, cylinder(0, 0.25, 0.2), iron, 0, 2.6, 0);
  return g;
}

export function makeCloud() {
  const g = new THREE.Group();
  const white = mat(0xffe8dc, { transparent: true, opacity: 0.5, depthWrite: false, roughness: 1 });
  for (let i = 0; i < 12; i++) {
    const puff = part(g, new THREE.IcosahedronGeometry(0.7 + Math.random(), 5), white, (i - 6) * 0.55, Math.random() * 0.7, Math.random() * 1.6 - 0.8);
    puff.scale.y = 0.55;
    puff.castShadow = false;
  }
  return g;
}
