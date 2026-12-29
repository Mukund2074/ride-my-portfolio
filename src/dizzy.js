// Cartoon dizziness: little sparrows and stars circling over the rider's head.
import * as THREE from 'three';
import { mat } from './materials.js';
import { part } from './shapes.js';

function makeSparrow() {
  const g = new THREE.Group();
  const brown = mat(0x8a5a34);
  const sphere = (r) => new THREE.SphereGeometry(r, 24, 16);
  part(g, sphere(0.09), brown).scale.set(0.85, 0.85, 1.25);
  part(g, sphere(0.07), 0xd9b38c, 0, -0.025, 0.02).scale.set(0.85, 0.8, 1.2); // belly
  part(g, sphere(0.06), brown, 0, 0.06, 0.1);
  part(g, new THREE.ConeGeometry(0.022, 0.06, 12).rotateX(Math.PI / 2), 0xf59f00, 0, 0.055, 0.18);
  for (const x of [-0.035, 0.035]) part(g, sphere(0.012), 0x0b0b0b, x, 0.08, 0.145);
  part(g, new THREE.ConeGeometry(0.04, 0.12, 8).rotateX(-Math.PI / 2).scale(1, 0.3, 1), brown, 0, 0.01, -0.14);
  const wings = [-1, 1].map((s) => {
    const wing = new THREE.Group();
    part(wing, sphere(0.07), 0x6b4226, s * 0.09, 0, 0).scale.set(1.5, 0.2, 0.8);
    wing.position.set(s * 0.04, 0.03, 0);
    g.add(wing);
    return { wing, s };
  });
  return { group: g, wings };
}

export function createDizzy(scene) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.045 : 0.11;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const star = new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: 0.03, bevelThickness: 0.012, bevelSize: 0.01 });
  const gold = mat(0xffd43b, { emissive: 0xffa200, emissiveIntensity: 0.8 });

  const ring = new THREE.Group();
  ring.visible = false;
  scene.add(ring);
  const birds = Array.from({ length: 3 }, () => makeSparrow());
  const stars = Array.from({ length: 3 }, () => new THREE.Mesh(star, gold));
  ring.add(...birds.map((bird) => bird.group), ...stars);

  let clock = 0;
  return function update(dt, show, position, quaternion, up) {
    ring.visible = show;
    if (!show) return;
    clock += dt;
    ring.position.copy(position).addScaledVector(up, 1.85);
    ring.quaternion.copy(quaternion);
    [...birds.map((bird) => bird.group), ...stars].forEach((item, i) => {
      const bird = i < birds.length;
      const a = clock * 3.2 + (bird ? i * 2.1 : (i - 3) * 2.1 + 1.05);
      item.position.set(Math.cos(a) * 0.62, Math.sin(clock * 5 + i) * 0.09, Math.sin(a) * 0.62);
      item.rotation.y = bird ? -a : clock * 4; // birds face the way they fly
    });
    for (const { wings } of birds) for (const { wing, s } of wings) wing.rotation.z = s * Math.sin(clock * 22) * 0.7;
  };
}
