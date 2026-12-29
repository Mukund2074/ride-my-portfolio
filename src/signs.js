import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Joins a model's meshes by material, so each house costs a handful of draw calls.
export function merged(model) {
  model.updateMatrixWorld(true);
  const parts = new Map();
  model.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geometry = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
    if (!parts.has(mesh.material)) parts.set(mesh.material, []);
    parts.get(mesh.material).push(geometry);
  });
  const group = new THREE.Group();
  for (const [material, geometries] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// Name board floating over a house, always facing the camera.
export function makeSign({ name, kind, color }) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(14 17 28 / 0.88)';
  ctx.beginPath();
  ctx.roundRect(4, 4, 632, 172, 30);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.fillText(name, 320, 86, 590);
  ctx.fillStyle = '#adb5bd';
  ctx.font = '36px system-ui, sans-serif';
  ctx.fillText(kind, 320, 140, 590);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture }));
  sign.scale.set(4.6, 1.3, 1);
  return sign;
}
