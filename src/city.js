// Corporate towers that fill the open land.
import * as THREE from 'three';
import { mat } from './materials.js';
import { part, box, cylinder } from './shapes.js';
import { merged } from './signs.js';

export const windowGlass = []; // lit up at night by the weather

// A wall of windows; some rooms have their lights on.
function facade(frame, pane, cols, rows, repeat = 1) {
  const draw = (wall, glass, lit) => {
    const canvas = document.createElement('canvas');
    canvas.width = cols * 32;
    canvas.height = rows * 32;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let x = 0; x < cols; x++) {
      for (let y = 0; y < rows; y++) {
        ctx.fillStyle = lit && (x * 7 + y * 13) % 5 < 2 ? lit : glass;
        ctx.fillRect(x * 32 + 3, y * 32 + 5, 26, 23);
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.repeat.x = repeat;
    texture.anisotropy = 4;
    return texture;
  };
  const material = new THREE.MeshStandardMaterial({
    map: draw(frame, pane), emissiveMap: draw('#000', '#000', '#ffd58a'), emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.18, metalness: 0.55,
  });
  windowGlass.push(material);
  return material;
}

const stoneTrim = mat(0xced4da, { roughness: 0.7 });
const roofing = mat(0x495057, { roughness: 0.8 });

export function makeOffices() {
  const blue = facade('#8d99ae', '#35618f', 6, 18);
  const green = facade('#dee2e6', '#2f6f6a', 8, 12);
  const bronze = facade('#5c4a3d', '#8a6a45', 5, 14);
  const silver = facade('#adb5bd', '#4a5d73', 6, 16, 4);

  const build = (add) => {
    const g = new THREE.Group();
    part(g, box(3.3, 2.2, 3.3), stoneTrim, 0, -0.5, 0); // lobby, deep enough to meet sloping ground
    part(g, box(1, 0.85, 0.08), roofing, 0, 1, 1.68);
    add(g);
    return merged(g);
  };
  const block = (g, material, w, h, d, y) => {
    part(g, box(w, h, d), material, 0, y + h / 2, 0);
    part(g, box(w + 0.15, 0.18, d + 0.15), stoneTrim, 0, y + h + 0.09, 0);
  };
  const plant = (g, y) => {
    part(g, box(0.7, 0.45, 0.6), roofing, -0.4, y + 0.4, 0.3);
    part(g, cylinder(0.03, 0.03, 1.6), roofing, 0.5, y + 1, -0.3);
  };
  return [
    build((g) => { block(g, blue, 2.8, 8, 2.8, 0.6); block(g, blue, 2.1, 4, 2.1, 8.6); plant(g, 12.6); }),
    build((g) => { block(g, green, 3.1, 7, 2.2, 0.6); plant(g, 7.6); }),
    build((g) => { block(g, bronze, 2.5, 10, 2.5, 0.6); part(g, new THREE.ConeGeometry(1.7, 1.8, 4).rotateY(Math.PI / 4), roofing, 0, 11.65, 0); }),
    build((g) => { part(g, cylinder(1.45, 1.45, 11), silver, 0, 6.1, 0); part(g, cylinder(1.55, 1.55, 0.25), stoneTrim, 0, 11.7, 0); plant(g, 11.8); }),
  ];
}
