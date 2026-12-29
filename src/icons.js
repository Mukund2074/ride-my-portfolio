// Flat 2D logos (24x24 SVG paths) turned into spinning 3D badges.
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const rect = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;

// Each icon is a list of filled paths. A subpath inside another cuts a hole.
const icons = {
  GitHub: ['M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12'], // Simple Icons, CC0
  LinkedIn: [rect(3, 9, 4, 12), circle(5, 5, 2.4), 'M10 9h3.8v1.8c.7-1.2 2.2-2.1 4.1-2.1 3 0 4.1 1.9 4.1 5.2V21h-4v-6.3c0-1.5-.3-2.6-1.8-2.6s-2.2 1.1-2.2 2.7V21h-4Z'],
  'My Portfolio': [circle(12, 7, 5), 'M3 22c0-5 4-8.5 9-8.5s9 3.500 9 8.500Z'],
  'DESKTOP PET': [circle(12, 16, 5), circle(4.500, 11, 2.400), circle(8.700, 6, 2.600), circle(15.300, 6, 2.600), circle(19.500, 11, 2.400)],
  'CODEXBAR FOR WINDOWS': [rect(3, 13, 4, 8), rect(10, 8, 4, 13), rect(17, 3, 4, 18)],
  'SOCIETY LIFT PORTAL': [`${rect(3, 2, 18, 20)}${rect(5, 4, 14, 16)}`, 'M8.500 11l3.500-5 3.500 5Z', 'M8.500 13h7l-3.500 5Z'],
  'TRIP PLANNER': [`M12 1a8 8 0 0 1 8 8c0 5.500-8 14-8 14S4 14.500 4 9a8 8 0 0 1 8-8Z${circle(12, 9, 3)}`],
  'DINK PICKLEBALL': ['M10 2a7 7 0 0 1 7 7c0 3-2 5-4.500 6L8 19.500 4.500 16 9 11.500C8 8 8 2 10 2Z', 'M5.500 17l1.500 1.500-3.500 3.500L2 20.500Z', circle(18.500, 18.500, 3.500)],
  STRUMTRACK: ['M12 23C7 17 2 11 2 6c0-3.500 5-5 10-5s10 1.500 10 5c0 5-5 11-10 17Z'],
  PLAYOO: [`M7 7h10a5 5 0 0 1 5 5v2a4 4 0 0 1-7 2.600H9A4 4 0 0 1 2 14v-2a5 5 0 0 1 5-5Z${rect(6, 11, 5, 2)}${circle(16, 11, 1.200)}${circle(18.500, 13.500, 1.200)}`],
  BLAZEBOX: [`${rect(2, 4, 20, 16)}M9 8l8 4-8 4Z`],
  'SMART PARKING SYSTEM': ['M5 2h8a7 7 0 0 1 0 14H10v6H5ZM10 7v4h3a2 2 0 0 0 0-4Z'],
  'SPS ADMIN PANEL': [`M12 1l9 4v7c0 5.500-4 9.500-9 11-5-1.500-9-5.500-9-11V5Z${circle(12, 10, 3)}${rect(11, 12, 2, 5)}`],
  'ANIMATION PORTFOLIO': ['M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z'],
  'GAME CENTER': [`${rect(3, 3, 18, 18)}${circle(8, 8, 1.800)}${circle(16, 8, 1.800)}${circle(12, 12, 1.800)}${circle(8, 16, 1.800)}${circle(16, 16, 1.800)}`],
  DAILYBURST: [`${rect(2, 4, 20, 16)}${rect(5, 7, 14, 3)}${rect(5, 12, 6, 5)}${rect(13, 12, 6, 2)}${rect(13, 15, 6, 2)}`],
  'DAILYBURST APP': [`${rect(6, 1, 12, 22)}${rect(8, 4, 8, 14)}${circle(12, 20.500, 1.200)}`],
};

const loader = new SVGLoader();
function glyph(paths) {
  const parts = paths.flatMap((d) => loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="${d}"/></svg>`).paths)
    .flatMap((path) => path.toShapes())
    .map((shape) => new THREE.ExtrudeGeometry(shape, { depth: 2, bevelThickness: 0.35, bevelSize: 0.25, bevelSegments: 3, curveSegments: 16 }));
  // SVG has y pointing down, so turn it over (a half turn keeps the faces outward).
  return mergeGeometries(parts).center().rotateX(Math.PI).scale(0.072, 0.072, 0.072);
}

const disc = new THREE.CylinderGeometry(1.3, 1.3, 0.28, 64).rotateX(Math.PI / 2);
const rim = new THREE.TorusGeometry(1.3, 0.12, 16, 64);
const gold = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, metalness: 0.8, roughness: 0.25 });
const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.25 });

export function makeBadge({ name, color }) {
  const badge = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.3, emissive: color, emissiveIntensity: 0.3 });
  badge.add(new THREE.Mesh(disc, face), new THREE.Mesh(rim, gold));
  const logo = glyph(icons[name] ?? [circle(12, 12, 8)]);
  for (const side of [1, -1]) {
    const mesh = new THREE.Mesh(logo, white);
    mesh.position.z = side * 0.18;
    mesh.rotation.y = side > 0 ? 0 : Math.PI;
    badge.add(mesh);
  }
  return badge;
}
