import * as THREE from 'three';

const loader = new THREE.TextureLoader();
export function texture(name, repeat = 1, isColor = true) {
  const t = loader.load(`${import.meta.env.BASE_URL}textures/${name}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const materials = new Map();
export function mat(color, options = {}) {
  const key = color + JSON.stringify(options);
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...options }));
  return materials.get(key);
}

export const bark = new THREE.MeshStandardMaterial({ map: texture('bark'), normalMap: texture('bark_normal', 1, false), roughness: 0.95 });
export const stone = new THREE.MeshStandardMaterial({ map: texture('rock'), normalMap: texture('rock_normal', 1, false), roughness: 0.9 });
export const paint = new THREE.MeshPhysicalMaterial({ color: 0xd9480f, roughness: 0.35, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
export const chrome = new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.15, metalness: 1 });

// Random grey speckle, used as fine surface grain.
function noise(repeat, low, scratches = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(256, 256);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data.fill(low + Math.random() * (255 - low), i, i + 3);
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  ctx.strokeStyle = 'rgb(255 255 255 / 0.5)';
  for (let i = 0; i < scratches; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.random() * 30 - 15, y + Math.random() * 8 - 4);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}

const grain = noise(5, 0);
const plush = (color, sheen) => new THREE.MeshPhysicalMaterial({ color, roughness: 1, bumpMap: grain, bumpScale: 1.2, sheen: 0.5, sheenColor: sheen, sheenRoughness: 0.8 });
export const whiteFur = plush(0xe9e6dc, 0xffffff);
export const blackFur = plush(0x151517, 0x444448);

// Dust and light scratches break up the reflections on the paint.
paint.roughnessMap = noise(2, 170, 90);
paint.roughness = 0.45;
