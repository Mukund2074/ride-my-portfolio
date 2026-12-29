// Time of day, rain and flocks of birds.
import * as THREE from 'three';
import { RADIUS } from './config.js';
import { mat } from './materials.js';
import { part } from './shapes.js';
import { windowGlass } from './city.js';

const DAY = 240; // seconds for a whole day

// hour 0..1: dawn, noon, dusk, night
const moods = [
  { at: 0.0, low: 0xf8a067, mid: 0x6f7fc0, high: 0x1b2a5c, sun: 0xffc58f, power: 2.6, fill: 0.5, stars: 0.5, env: 0.6 },
  { at: 0.25, low: 0x9cc4ee, mid: 0x5e9be0, high: 0x2457b0, sun: 0xfff1d8, power: 2.1, fill: 0.4, stars: 0, env: 0.35 },
  { at: 0.55, low: 0xff8a4c, mid: 0x6a5a9c, high: 0x141c48, sun: 0xff9a5c, power: 2.4, fill: 0.45, stars: 0.6, env: 0.55 },
  { at: 0.78, low: 0x1d2a4a, mid: 0x0e1730, high: 0x03050f, sun: 0x8fa8ff, power: 0.7, fill: 0.3, stars: 1, env: 0.18 },
  { at: 1.0, low: 0xf8a067, mid: 0x6f7fc0, high: 0x1b2a5c, sun: 0xffc58f, power: 2.6, fill: 0.5, stars: 0.5, env: 0.6 },
];

export function createWeather(scene, { sky, sun, hemisphere }) {
  let hour = 0.5;
  let raining = false;

  const drops = 1400;
  const points = new Float32Array(drops * 6);
  for (let i = 0; i < drops; i++) {
    const x = (Math.random() - 0.5) * 30, y = Math.random() * 14, z = (Math.random() - 0.5) * 30;
    points.set([x, y, z, x + 0.03, y + 0.45, z], i * 6);
  }
  const rain = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage)),
    new THREE.LineBasicMaterial({ color: 0xb8cbe8, transparent: true, opacity: 0.5 }),
  );
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  const feather = mat(0x2b2f38);
  const flocks = Array.from({ length: 5 }, () => {
    const pivot = new THREE.Group();
    const axis = new THREE.Vector3().randomDirection();
    const start = new THREE.Vector3().randomDirection().projectOnPlane(axis).normalize();
    const birds = Array.from({ length: 7 }, (_, i) => {
      const bird = new THREE.Group();
      part(bird, new THREE.CapsuleGeometry(0.07, 0.25, 4, 12).rotateX(Math.PI / 2), feather);
      const wings = [-1, 1].map((s) => {
        const wing = new THREE.Group();
        part(wing, new THREE.ConeGeometry(0.13, 0.55, 8).rotateZ(-s * Math.PI / 2).scale(1, 0.12, 1), feather, s * 0.28, 0, 0);
        bird.add(wing);
        return { wing, s };
      });
      const rank = Math.ceil(i / 2) * (i % 2 ? 1 : -1); // V formation
      const at = start.clone().multiplyScalar(RADIUS + 11)
        .addScaledVector(axis, rank * 0.8).addScaledVector(new THREE.Vector3().crossVectors(axis, start), -Math.abs(rank) * 0.8);
      bird.position.copy(at);
      const up = at.clone().normalize();
      const forward = new THREE.Vector3().crossVectors(axis, up).normalize();
      bird.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, forward), up, forward));
      pivot.add(bird);
      return { wings, phase: i };
    });
    scene.add(pivot);
    return { pivot, axis, birds, speed: 0.04 + Math.random() * 0.04 };
  });

  const from = new THREE.Color();
  const to = new THREE.Color();
  const blend = (color, key, a, b, t) => color.copy(from.set(a[key])).lerp(to.set(b[key]), t);
  let clock = 0;

  return {
    get night() {
      return hour > 0.66 && hour < 0.94;
    },
    get raining() {
      return raining;
    },
    skip() {
      hour = (hour + 0.25) % 1;
    },
    toggleRain() {
      raining = !raining;
      rain.visible = raining;
      return raining;
    },
    update(dt, position, heading) {
      clock += dt;
      hour = (hour + dt / DAY) % 1;
      const i = moods.findIndex((mood, k) => hour >= mood.at && hour < moods[k + 1].at);
      const a = moods[i], b = moods[i + 1];
      const t = (hour - a.at) / (b.at - a.at);
      const dull = raining ? 0.55 : 1;
      blend(sky.low, 'low', a, b, t).multiplyScalar(dull);
      blend(sky.mid, 'mid', a, b, t).multiplyScalar(dull);
      blend(sky.high, 'high', a, b, t).multiplyScalar(dull);
      blend(sun.color, 'sun', a, b, t);
      sun.intensity = THREE.MathUtils.lerp(a.power, b.power, t) * dull;
      hemisphere.intensity = THREE.MathUtils.lerp(a.fill, b.fill, t);
      scene.environmentIntensity = THREE.MathUtils.lerp(a.env, b.env, t);
      sky.stars.opacity = raining ? 0 : THREE.MathUtils.lerp(a.stars, b.stars, t);
      scene.fog.color.copy(sky.low).lerp(sky.mid, 0.6);
      scene.fog.near = raining ? 14 : 30;
      scene.fog.far = raining ? 70 : 110;

      const night = hour > 0.62 && hour < 0.96;
      for (const glass of windowGlass) glass.emissiveIntensity = night ? 0.9 : 0.1;
      for (const flock of flocks) {
        flock.pivot.rotateOnAxis(flock.axis, flock.speed * dt);
        for (const { wings, phase } of flock.birds) for (const { wing, s } of wings) wing.rotation.z = s * Math.sin(clock * 9 + phase) * 0.55;
      }
      if (!raining) return;
      for (let d = 0; d < drops; d++) {
        const k = d * 6;
        let y = points[k + 1] - 18 * dt;
        if (y < 0) y += 14;
        points[k + 1] = y;
        points[k + 4] = y + 0.45;
      }
      rain.geometry.attributes.position.needsUpdate = true;
      rain.position.copy(position);
      rain.quaternion.copy(heading);
    },
  };
}
