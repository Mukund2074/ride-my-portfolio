// A replica of London's Tower Bridge over the river, plus the boats that pass under it.
import * as THREE from 'three';
import { RADIUS } from './config.js';
import { mat, stone } from './materials.js';
import { part, box, cylinder } from './shapes.js';
import { river, roads, roadDistance, PATH } from './roads.js';
import { merged } from './signs.js';

const WATER = -0.85;
const { centre, road, flow } = river;
const along = new THREE.Vector3().crossVectors(road, centre).normalize(); // road direction over the bridge
const side = road; // across the road

// A point `z` units along the road, `x` across it and `y` above the deck, following the planet's curve.
function spot(x, y, z) {
  return centre.clone().multiplyScalar(Math.cos(z / RADIUS)).addScaledVector(along, Math.sin(z / RADIUS))
    .addScaledVector(side, x / RADIUS).normalize().multiplyScalar(RADIUS + y);
}
function stand(object, x, y, z) {
  const up = spot(x, 0, z).normalize();
  const forward = spot(x, 0, z + 1).sub(spot(x, 0, z)).projectOnPlane(up).normalize();
  object.position.copy(up).multiplyScalar(RADIUS + y);
  object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, forward), up, forward));
  return object;
}

const limestone = mat(0xd8cbb0, { roughness: 0.85 });
const slate = mat(0x4a5568, { roughness: 0.55, metalness: 0.3 });
const blue = mat(0x2f80c4, { roughness: 0.4, metalness: 0.5 });
const white = mat(0xf1f3f5, { roughness: 0.5, metalness: 0.3 });
const gold = mat(0xf2c14e, { roughness: 0.3, metalness: 0.9 });
const glass = mat(0x223447, { roughness: 0.1, metalness: 0.7, emissive: 0xffc56b, emissiveIntensity: 0.25 });

export function buildBridge(scene) {
  const reach = river.roadHalf + PATH; // half width of the deck
  const pillar = reach + 1.3;
  const towerZ = 13;
  const span = 31; // from each tower to its bank
  const end = towerZ + span + 2;
  const dummy = new THREE.Object3D();
  const many = (geometry, material, transforms) => {
    const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
    transforms.forEach(([x, y, z], i) => {
      stand(dummy, x, y, z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  };

  const tube = (points, radius, material) => {
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 8, radius, 12), material);
    mesh.castShadow = true;
    scene.add(mesh);
  };

  for (const z of [-towerZ, towerZ]) {
    const tower = new THREE.Group();
    for (const x of [-pillar, pillar]) {
      part(tower, box(3.4, 4.2, 4.4), stone, x, -2.45, 0); // pier in the river
      part(tower, cylinder(1.7, 1.7, 4.2), stone, x, -2.45, 2.2);
      part(tower, cylinder(1.7, 1.7, 4.2), stone, x, -2.45, -2.2);
      part(tower, box(2.2, 10, 2.6), limestone, x, 5.2, 0);
      for (const y of [2.6, 4.8, 7.4, 9.6]) part(tower, box(2.45, 0.22, 2.85), white, x, y, 0);
      for (const y of [1.6, 3.7, 6, 8.5]) {
        for (const face of [-1.31, 1.31]) for (const dx of [-0.45, 0.45]) part(tower, box(0.36, 0.8, 0.06), glass, x + dx, y, face);
      }
      for (const dx of [-1.05, 1.05]) {
        for (const dz of [-1.25, 1.25]) {
          part(tower, cylinder(0.34, 0.34, 11.2), limestone, x + dx, 5.8, dz); // corner turrets
          part(tower, new THREE.ConeGeometry(0.45, 1.5, 24), slate, x + dx, 12.1, dz);
          part(tower, new THREE.SphereGeometry(0.12, 16, 12), gold, x + dx, 12.95, dz);
        }
      }
      part(tower, new THREE.ConeGeometry(1.35, 3, 4).rotateY(Math.PI / 4), slate, x, 11.7, 0);
      part(tower, cylinder(0.05, 0.05, 1.2), gold, x, 13.6, 0);
    }
    // the stonework spanning the road
    part(tower, box(pillar * 2, 2.2, 2.2), limestone, 0, 7.4, 0);
    part(tower, box(pillar * 2, 0.25, 2.5), white, 0, 6.2, 0);
    part(tower, box(pillar * 2, 0.25, 2.5), white, 0, 8.6, 0);
    for (let x = -pillar + 1.6; x < pillar - 1.2; x += 1.1) {
      for (const face of [-1.13, 1.13]) part(tower, box(0.4, 1.1, 0.06), glass, x, 7.4, face);
    }
    const arch = new THREE.TorusGeometry(reach - 0.3, 0.3, 16, 64, Math.PI).scale(1, 0.3, 1);
    for (const face of [-0.9, 0.9]) part(tower, arch, limestone, 0, 3.9, face);
    scene.add(stand(merged(tower), 0, 0, z));
  }

  const posts = [], slabs = [];
  for (const x of [-pillar, pillar]) {
    // high walkways between the towers, with their lattice
    const steps = (from, to, count, point) => Array.from({ length: count + 1 }, (_, i) => point(from + ((to - from) * i) / count));
    for (const y of [9.1, 10.4]) tube(steps(-towerZ, towerZ, 16, (z) => spot(x, y, z)), 0.14, blue);
    for (let i = 0; i < 24; i++) {
      const z = -towerZ + (i / 24) * towerZ * 2, next = z + (towerZ * 2) / 24;
      tube([spot(x, i % 2 ? 9.1 : 10.4, z), spot(x, i % 2 ? 10.4 : 9.1, next)], 0.06, white);
    }
    // main cable slung between the towers, over the middle of the river
    const sag = (z) => 1.5 + 6.6 * (z / towerZ) ** 2;
    tube(steps(1 - towerZ, towerZ - 1, 16, (z) => spot(x, sag(z), z)), 0.15, blue);
    for (let z = 3 - towerZ; z < towerZ - 1; z += 2) tube([spot(x, sag(z), z), spot(x, 0.2, z)], 0.035, white);
    for (const way of [-1, 1]) {
      // suspension chains down to the banks, with hangers
      const chain = steps(0, 1, 16, (t) => spot(x, 0.7 + 7.6 * (1 - t) ** 2, way * (towerZ + 1 + t * span)));
      tube(chain, 0.17, blue);
      for (let i = 1; i < 16; i++) tube([chain[i], spot(x, 0.2, way * (towerZ + 1 + (i / 16) * span))], 0.035, white);
      // fan of stay cables from the top of each tower
      for (let i = 1; i <= 6; i++) tube([spot(x, 10.6, way * (towerZ + 1)), spot(x, 0.3, way * (towerZ + 2 + i * 4.3))], 0.025, white);
      const abutment = new THREE.Group();
      part(abutment, box(0.9, 3.2, 0.9), stone, 0, 0.2, 0);
      part(abutment, box(1.15, 0.2, 1.15), white, 0, 1.85, 0);
      part(abutment, new THREE.ConeGeometry(0.75, 1, 4).rotateY(Math.PI / 4), slate, 0, 2.45, 0);
      scene.add(stand(merged(abutment), x, 0, way * (towerZ + span + 1.5)));
    }
    // railings along the deck
    tube(steps(-end, end, 80, (z) => spot(Math.sign(x) * reach, 0.85, z)), 0.07, blue);
    for (let z = -end; z <= end; z += 1.1) posts.push([Math.sign(x) * reach, 0.48, z]);
  }
  many(cylinder(0.045, 0.045, 0.75), white, posts);
  // the deck's underside, in narrow strips so the flat boxes don't poke up through the curved road
  for (let z = -28; z <= 28; z += 1.5) for (let x = -reach + 0.75; x < reach; x += 1.5) slabs.push([x, -0.22, z]);
  many(box(1.5, 0.3, 1.55), slate, slabs);

  // Any other road that meets the water gets a plain causeway underneath.
  const deck = [], legs = [];
  const place = new THREE.Vector3();
  const turn = new THREE.Matrix4();
  for (const piece of roads) {
    const steps = Math.ceil((piece.length * RADIUS) / 1.2);
    for (let i = 0; i <= steps; i++) {
      const at = piece.a.clone().applyAxisAngle(piece.normal, (piece.length * i) / steps);
      if (roadDistance.river(at) > 1 || Math.abs(Math.asin(at.dot(road))) * RADIUS < reach + 1) continue;
      const forward = new THREE.Vector3().crossVectors(piece.normal, at);
      turn.makeBasis(new THREE.Vector3().crossVectors(at, forward), at, forward);
      const put = (list, x, y) => {
        place.copy(at).addScaledVector(piece.normal, x / RADIUS).normalize().multiplyScalar(RADIUS + y);
        list.push(turn.clone().setPosition(place));
      };
      const half = piece.half + PATH;
      for (let x = -half + 0.75; x < half; x += 1.5) put(deck, x, -0.22);
      if (i % 4 === 0) for (const x of [1 - half, half - 1]) put(legs, x, -1.7);
    }
  }
  for (const [geometry, material, list] of [[box(1.5, 0.3, 1.25), slate, deck], [cylinder(0.3, 0.4, 2.8), stone, legs]]) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Low motor boats that fit under the deck, sailing up and down the river.
  const boats = Array.from({ length: 12 }, (_, i) => {
    const boat = new THREE.Group();
    const hull = new THREE.CapsuleGeometry(0.42, 1.5, 12, 32).rotateX(Math.PI / 2).scale(1, 0.45, 1);
    part(boat, hull, mat([0xc92a2a, 0xf8f9fa, 0x1864ab, 0x2b8a3e, 0xf59f00][i % 5]), 0, 0.12, 0);
    part(boat, box(0.6, 0.06, 1.6), 0x8b5a2b, 0, 0.31, 0);
    part(boat, box(0.46, 0.24, 0.6), white, 0, 0.44, -0.25);
    for (const x of [-1, 1]) part(boat, box(0.07, 0.02, 2.4), mat(0xffffff, { transparent: true, opacity: 0.4 }), x * 0.5, 0.02, -2).rotation.y = x * 0.2;
    const group = merged(boat);
    scene.add(group);
    return { group, s: (i / 12) * 52 - 26, way: i % 2 ? 1 : -1, lane: [2.5, 6, 9.5, 16, 19][i % 5] * (i % 2 ? 1 : -1), speed: 2 + Math.random() * 2 };
  });

  const up = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  let clock = 0;
  return function update(dt) {
    clock += dt;
    boats.forEach((boat, i) => {
      boat.s += boat.way * boat.speed * dt;
      if (Math.abs(boat.s) > 26) boat.way = -Math.sign(boat.s);
      // The river runs across the road, so its course is a circle around `flow`.
      up.copy(centre).applyAxisAngle(flow, boat.s / RADIUS).addScaledVector(flow, (boat.lane * boat.way) / RADIUS).normalize();
      ahead.crossVectors(flow, up).multiplyScalar(boat.way).normalize();
      boat.group.position.copy(up).multiplyScalar(RADIUS + WATER + Math.sin(clock * 2 + i) * 0.04);
      boat.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, ahead), up, ahead));
    });
  };
}
