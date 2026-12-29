// Animals that wander and graze. Built from smooth rounded shapes.
import * as THREE from 'three';
import { mat } from './materials.js';
import { part } from './shapes.js';
import { merged } from './signs.js';

const capsule = (r, length) => new THREE.CapsuleGeometry(r, length, 12, 32);
const sphere = (r) => new THREE.SphereGeometry(r, 32, 24);
const cone = (r, h) => new THREE.ConeGeometry(r, h, 24);

function hide(base, patches) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = patches;
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    for (let j = 0; j < 5; j++) {
      ctx.beginPath();
      ctx.ellipse(x + Math.random() * 30 - 15, y + Math.random() * 30 - 15, 8 + Math.random() * 18, 6 + Math.random() * 14, Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
}

// size: half body length. Everything faces +Z and stands on y = 0.
const kinds = {
  cow: { coat: () => hide('#f1ede4', '#3a2a20'), body: 0.38, length: 0.65, legs: 0.6, neck: 0.3, head: 0.22, muzzle: 0xe8a598, horns: true, tail: 0.6, speed: 0.6 },
  dog: { coat: () => hide('#c68a4a', '#8a5a2b'), body: 0.17, length: 0.32, legs: 0.34, neck: 0.16, head: 0.14, muzzle: 0x3b2a1e, tail: 0.3, speed: 1.6 },
  deer: { coat: () => hide('#a86b3c', '#c99a6b'), body: 0.23, length: 0.45, legs: 0.66, neck: 0.42, head: 0.14, muzzle: 0x2b1d14, antlers: true, tail: 0.14, speed: 1.1 },
  sheep: { coat: () => mat(0xeee8da, { roughness: 1 }), body: 0.3, length: 0.34, legs: 0.34, neck: 0.12, head: 0.15, muzzle: 0x2b2622, wool: true, tail: 0.1, speed: 0.6 },
};
const coats = new Map();

export function makeAnimal(name) {
  const k = kinds[name];
  if (!coats.has(name)) coats.set(name, k.coat());
  const coat = coats.get(name);
  const dark = mat(name === 'sheep' ? 0x2b2622 : 0x2e2018);
  const belly = k.legs + k.body * 0.7;

  const body = new THREE.Group();
  part(body, capsule(k.body, k.length).rotateX(Math.PI / 2), coat, 0, belly, 0);
  part(body, sphere(k.body * 1.06), coat, 0, belly + k.body * 0.08, k.length * 0.35);
  if (k.wool) {
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, z = (Math.random() - 0.5) * (k.length + k.body);
      part(body, sphere(k.body * 0.38), coat, Math.cos(a) * k.body * 0.85, belly + Math.sin(a) * k.body * 0.85, z);
    }
  }
  part(body, capsule(k.body * 0.09, k.tail), coat, 0, belly - k.tail * 0.3, -(k.length / 2 + k.body * 0.95)).rotation.x = 0.35;
  if (name === 'cow') part(body, sphere(0.15), 0xe8a598, 0, belly - k.body * 0.85, -0.2);

  // Neck and head pivot together, so the animal can graze.
  const neck = new THREE.Group();
  neck.position.set(0, belly + k.body * 0.2, k.length / 2 + k.body * 0.5);
  const skull = new THREE.Group();
  const lift = k.neck * 0.8;
  part(skull, capsule(k.head * 0.62, k.neck), coat, 0, lift / 2, k.neck * 0.3).rotation.x = 0.6;
  part(skull, sphere(k.head), coat, 0, lift, k.neck * 0.62);
  part(skull, capsule(k.head * 0.55, k.head * 0.7).rotateX(Math.PI / 2), coat, 0, lift - k.head * 0.25, k.neck * 0.62 + k.head * 0.85);
  part(skull, sphere(k.head * 0.45), k.muzzle, 0, lift - k.head * 0.28, k.neck * 0.62 + k.head * 1.45);
  for (const s of [-1, 1]) {
    part(skull, sphere(k.head * 0.13), mat(0x0b0b0b, { roughness: 0.15 }), s * k.head * 0.62, lift + k.head * 0.25, k.neck * 0.62 + k.head * 0.72);
    const ear = part(skull, sphere(k.head * 0.4), coat, s * k.head * 1.05, lift + k.head * 0.55, k.neck * 0.55);
    ear.scale.set(name === 'dog' ? 0.6 : 1.1, name === 'dog' ? 1.3 : 0.55, 0.3);
    ear.rotation.z = s * 0.5;
    if (k.horns) part(skull, cone(0.04, 0.22), 0xe9d8a6, s * 0.14, lift + 0.24, k.neck * 0.6).rotation.z = -s * 0.6;
    if (k.antlers) {
      for (const [dx, dy, tilt, size] of [[0.08, 0.28, 0.35, 0.42], [0.18, 0.34, 0.9, 0.22], [0.06, 0.45, -0.3, 0.2]]) {
        part(skull, capsule(0.016, size), 0x6b4a2b, s * dx, lift + dy, k.neck * 0.55).rotation.z = -s * tilt;
      }
    }
  }
  neck.add(merged(skull));

  const group = new THREE.Group();
  group.add(merged(body), neck);
  const legs = [];
  for (const [x, z, swing] of [[-1, 1, 1], [1, 1, -1], [-1, -1, -1], [1, -1, 1]]) {
    const hip = new THREE.Group();
    hip.position.set(x * k.body * 0.55, belly - k.body * 0.3, z * (k.length / 2 + k.body * 0.25));
    const length = hip.position.y;
    part(hip, capsule(k.body * 0.2, length * 0.75), coat, 0, -length * 0.45, 0);
    part(hip, capsule(k.body * 0.17, 0.02), dark, 0, -length + k.body * 0.18, 0);
    group.add(hip);
    legs.push({ mesh: hip, swing });
  }
  return { group, legs, neck, speed: k.speed, size: k.body + k.length * 0.6 };
}
