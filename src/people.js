// Pedestrians: smooth, jointed figures. Some carry a grudge.
import * as THREE from 'three';
import { mat } from './materials.js';
import { part } from './shapes.js';
import { merged } from './signs.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const capsule = (r, length) => new THREE.CapsuleGeometry(r, length, 10, 24);
const sphere = (r) => new THREE.SphereGeometry(r, 32, 24);

const torso = capsule(0.17, 0.3);
const hips = sphere(0.15);
const neck = capsule(0.055, 0.06);
const head = sphere(0.14);
const hair = new THREE.SphereGeometry(0.15, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
const eye = sphere(0.018);
const nose = sphere(0.025);
const thigh = capsule(0.075, 0.42).translate(0, -0.27, 0); // pivots at the hip
const shoe = sphere(0.075).scale(1, 0.65, 1.7).translate(0, -0.55, 0.05);
const arm = capsule(0.048, 0.34).translate(0, -0.2, 0); // pivots at the shoulder
const hand = sphere(0.055).translate(0, -0.45, 0);
const stick = new THREE.CylinderGeometry(0.03, 0.04, 1.1, 16).translate(0, 0.45, 0);

export function makePerson() {
  const shirt = pick([0xe03131, 0x1c7ed6, 0x2f9e44, 0xf08c00, 0x9c36b5, 0xf1f3f5]);
  const skin = pick([0xf1c27d, 0xc68642, 0x8d5524, 0xe0ac69]);
  const trousers = pick([0x343a40, 0x1e3a5f, 0x5c4033]);
  const body = new THREE.Group();
  part(body, torso, shirt, 0, 0.9, 0).scale.set(1.05, 1, 0.75);
  part(body, hips, trousers, 0, 0.66, 0).scale.set(1, 0.8, 0.75);
  part(body, neck, skin, 0, 1.23, 0);
  part(body, head, skin, 0, 1.39, 0);
  part(body, hair, 0x241a12, 0, 1.41, -0.01);
  for (const s of [-1, 1]) part(body, eye, 0x111111, s * 0.05, 1.41, 0.13);
  part(body, nose, skin, 0, 1.37, 0.14);
  const group = new THREE.Group();
  group.add(merged(body));

  const limbs = [];
  let rightArm;
  for (const s of [-1, 1]) {
    for (const [meshes, y, x, swing] of [[[[thigh, trousers], [shoe, 0x2b2b2b]], 0.62, 0.09, s], [[[arm, shirt], [hand, skin]], 1.11, 0.23, -s]]) {
      const joint = new THREE.Group();
      joint.position.set(s * x, y, 0);
      for (const [geometry, color] of meshes) part(joint, geometry, color);
      group.add(joint);
      limbs.push({ mesh: joint, swing });
      if (y > 1 && s < 0) rightArm = joint;
    }
  }
  const weapon = part(rightArm, stick, mat(0x8b5a2b, { roughness: 0.9 }), 0, -0.45, 0);
  weapon.visible = false;
  return { group, limbs, rightArm, weapon };
}
