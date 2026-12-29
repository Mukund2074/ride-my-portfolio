import * as THREE from 'three';
import { mat } from './materials.js';

export function part(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, typeof material === 'number' ? mat(material) : material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ball = (r) => new THREE.SphereGeometry(r, 64, 48);
export const capsule = (r, length) => new THREE.CapsuleGeometry(r, length, 12, 32);
export const cylinder = (top, bottom, h) => new THREE.CylinderGeometry(top, bottom, h, 48);
export const torus = (r, tube, arc = Math.PI * 2) => new THREE.TorusGeometry(r, tube, 24, 72, arc);

// Capsule stretched between two points, for limbs and pipes.
export function limb(parent, material, r, from, to) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const mesh = part(parent, capsule(r, a.distanceTo(b)), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return mesh;
}
