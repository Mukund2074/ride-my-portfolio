import * as THREE from 'three';
import { mat, paint, chrome, whiteFur, blackFur } from './materials.js';
import { part, box, ball, capsule, cylinder, torus, limb } from './shapes.js';

function makeWheel(width) {
  const g = new THREE.Group();
  const rubber = mat(0x141414, { roughness: 0.95 });
  part(g, torus(0.27, 0.09).rotateY(Math.PI / 2), rubber).scale.x = width;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    part(g, box(0.15 * width, 0.022, 0.03), rubber, 0, Math.cos(a) * 0.355, Math.sin(a) * 0.355).rotation.x = a;
  }
  part(g, torus(0.19, 0.022).rotateY(Math.PI / 2), chrome);
  part(g, cylinder(0.14, 0.14, 0.03).rotateZ(Math.PI / 2), mat(0x868e96, { metalness: 0.9, roughness: 0.35 }), 0.09, 0, 0); // brake disc
  part(g, cylinder(0.055, 0.055, 0.2).rotateZ(Math.PI / 2), chrome);
  for (let i = 0; i < 9; i++) part(g, box(0.014, 0.38, 0.014), chrome).rotation.x = (i * Math.PI) / 9;
  return g;
}

function spring(x, y, z) {
  const points = Array.from({ length: 120 }, (_, i) => {
    const a = (i / 120) * Math.PI * 12;
    return new THREE.Vector3(x + Math.cos(a) * 0.05, y + (i / 120) * 0.3, z + Math.sin(a) * 0.05);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 240, 0.012, 8);
}

// A road motorcycle with its rider. Faces -Z, wheels touch y = 0. `wheels` are returned so they can spin.
export function makeBike() {
  const g = new THREE.Group();
  const white = whiteFur;
  const black = blackFur;
  const leather = mat(0x1d1512, { roughness: 0.55 });
  const engine = mat(0x495057, { metalness: 0.85, roughness: 0.4 });
  const frame = mat(0x212529, { metalness: 0.7, roughness: 0.4 });
  const lens = mat(0xfff8d6, { emissive: 0xffe58a, emissiveIntensity: 2.5 });
  const tail = mat(0xff4d4d, { emissive: 0xe03131, emissiveIntensity: 1.8 });
  const amber = mat(0xffa94d, { emissive: 0xfd7e14, emissiveIntensity: 1 });

  const wheels = [[-0.86, 0.85], [0.82, 1.35]].map(([z, width]) => {
    const wheel = makeWheel(width);
    wheel.position.set(0, 0.368, z);
    g.add(wheel);
    part(g, new THREE.TorusGeometry(0.43, 0.06, 16, 48, Math.PI * 0.6).rotateZ(0.63).rotateY(Math.PI / 2), paint, 0, 0.368, z).scale.x = 1.6;
    return wheel;
  });

  // frame, engine and exhaust
  for (const s of [-1, 1]) {
    limb(g, frame, 0.035, [s * 0.1, 1.0, -0.5], [s * 0.14, 0.5, -0.2]);
    limb(g, frame, 0.035, [s * 0.14, 0.5, -0.2], [s * 0.14, 0.52, 0.3]);
    limb(g, frame, 0.04, [s * 0.12, 0.52, 0.2], [s * 0.11, 0.368, 0.82]); // swing arm
    limb(g, frame, 0.03, [s * 0.1, 1.0, -0.45], [s * 0.12, 0.86, 0.5]);
    part(g, spring(s * 0.15, 0.45, 0.6), chrome);
    limb(g, chrome, 0.02, [s * 0.15, 0.45, 0.6], [s * 0.13, 0.86, 0.55]);
    limb(g, chrome, 0.045, [s * 0.11, 0.368, -0.86], [s * 0.12, 0.8, -0.7]); // fork legs
    limb(g, frame, 0.055, [s * 0.12, 0.8, -0.7], [s * 0.12, 1.14, -0.56]);
    limb(g, chrome, 0.025, [s * 0.16, 0.46, 0.02], [s * 0.34, 0.46, 0.02]); // foot pegs
    limb(g, chrome, 0.012, [s * 0.28, 1.2, -0.52], [s * 0.45, 1.42, -0.5]); // mirrors
    part(g, ball(0.075), chrome, s * 0.46, 1.44, -0.5).scale.set(1.2, 0.75, 0.35);
    limb(g, leather, 0.045, [s * 0.3, 1.18, -0.5], [s * 0.47, 1.17, -0.47]); // grips
    part(g, ball(0.038), amber, s * 0.22, 1.0, -0.78);
    part(g, ball(0.038), amber, s * 0.2, 0.86, 0.98);
    part(g, box(0.05, 0.2, 0.4), paint, s * 0.17, 0.74, 0.22).rotation.x = -0.15; // side panels
  }
  part(g, box(0.3, 0.3, 0.36), engine, 0, 0.56, -0.04);
  for (let i = 0; i < 7; i++) part(g, box(0.38, 0.016, 0.3), engine, 0, 0.66 + i * 0.033, -0.12).rotation.x = -0.25; // cooling fins
  for (const x of [-0.16, 0.16]) part(g, cylinder(0.14, 0.14, 0.09).rotateZ(Math.PI / 2), chrome, x, 0.5, 0.06);
  limb(g, chrome, 0.035, [0.14, 0.7, -0.25], [0.2, 0.38, -0.3]);
  limb(g, chrome, 0.035, [0.2, 0.38, -0.3], [0.2, 0.36, 0.35]);
  limb(g, chrome, 0.075, [0.21, 0.4, 0.4], [0.24, 0.55, 1.08]); // silencer
  part(g, torus(0.05, 0.02), black, 0.243, 0.563, 1.17);

  // tank, seat and tail
  part(g, ball(0.24), paint, 0, 0.99, -0.22).scale.set(0.95, 0.85, 1.45);
  part(g, cylinder(0.06, 0.06, 0.03), chrome, 0, 1.19, -0.26);
  limb(g, leather, 0.11, [0, 0.94, 0.14], [0, 0.93, 0.56]);
  part(g, capsule(0.13, 0.3).rotateX(Math.PI / 2 - 0.18), paint, 0, 0.93, 0.76).scale.set(1, 0.75, 1);
  part(g, box(0.16, 0.07, 0.05), tail, 0, 0.93, 1.07);
  part(g, box(0.24, 0.14, 0.02), 0xf8f9fa, 0, 0.72, 1.14); // number plate

  // handlebar and headlamp
  limb(g, chrome, 0.028, [-0.36, 1.18, -0.51], [0.36, 1.18, -0.51]);
  part(g, ball(0.17), paint, 0, 1.08, -0.7);
  part(g, torus(0.125, 0.022), chrome, 0, 1.08, -0.85);
  part(g, ball(0.118), lens, 0, 1.08, -0.835).scale.z = 0.4;
  part(g, cylinder(0.075, 0.075, 0.06).rotateX(Math.PI / 2 - 0.6), frame, 0, 1.25, -0.56); // gauge

  // panda, leaning into the ride
  part(g, ball(0.31), white, 0, 1.34, 0.18).scale.set(1, 1.2, 0.92);
  part(g, ball(0.31), white, 0, 1.86, -0.04).scale.set(1.1, 0.95, 0.95);
  part(g, ball(0.085), white, 0, 1.14, 0.48);
  part(g, torus(0.215, 0.065).rotateX(Math.PI / 2 - 0.35), 0x1864ab, 0, 1.62, 0.05); // scarf
  limb(g, mat(0x1864ab), 0.042, [0.11, 1.63, 0.24], [0.24, 1.5, 0.62]);
  part(g, new THREE.SphereGeometry(0.362, 64, 24, 0, Math.PI * 2, 0, Math.PI * 0.4), paint, 0, 1.89, -0.04); // helmet
  part(g, torus(0.345, 0.017).rotateX(Math.PI / 2), chrome, 0, 2.0, -0.04);
  part(g, ball(0.13), white, 0, 1.78, -0.3).scale.set(1, 0.75, 0.8); // muzzle
  part(g, ball(0.048), mat(0x0b0b0b, { roughness: 0.2 }), 0, 1.82, -0.41);
  for (const s of [-1, 1]) {
    part(g, ball(0.11), black, s * 0.27, 2.17, 0.0); // ears
    part(g, ball(0.088), black, s * 0.14, 1.9, -0.31).scale.set(0.85, 1.15, 0.55); // eye patches
    part(g, ball(0.032), mat(0x111111, { roughness: 0.05 }), s * 0.13, 1.91, -0.355);
    limb(g, black, 0.085, [s * 0.26, 1.52, 0.04], [s * 0.34, 1.33, -0.24]); // upper arms
    limb(g, black, 0.075, [s * 0.34, 1.33, -0.24], [s * 0.38, 1.2, -0.48]); // forearms
    limb(g, black, 0.11, [s * 0.18, 1.1, 0.2], [s * 0.3, 0.98, -0.2]); // thighs
    limb(g, black, 0.085, [s * 0.3, 0.98, -0.2], [s * 0.29, 0.56, -0.02]); // shins
    part(g, ball(0.09), black, s * 0.29, 0.52, -0.05).scale.set(0.9, 0.6, 1.4); // feet
  }

  // Headlamp: a real light plus a faint visible beam.
  const spot = new THREE.SpotLight(0xffe8a1, 0, 24, 0.5, 0.6);
  spot.position.set(0, 1.12, -0.95);
  spot.target.position.set(0, 0, -8);
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.6, 4.5, 48, 1, true).translate(0, -2.25, 0).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.03, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.set(0, 1.1, -0.9);
  beam.rotation.x = -0.14;
  g.add(spot, spot.target, beam);
  function lights(on) {
    spot.intensity = on ? 45 : 0;
    beam.visible = on;
  }
  lights(true);
  return { group: g, wheels, lights };
}
