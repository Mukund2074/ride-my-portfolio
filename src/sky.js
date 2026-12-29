import * as THREE from 'three';
import { mat } from './materials.js';

// Sunset sky. The horizon follows `up`, so it stays level anywhere on the planet.
export function makeSky(scene) {
  const up = new THREE.Vector3(0, 1, 0);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(500, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { up: { value: up }, low: { value: new THREE.Color(0xf26b38) }, mid: { value: new THREE.Color(0x383d85) }, high: { value: new THREE.Color(0x030514) } },
      vertexShader: 'varying vec3 ray; void main() { ray = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 up, low, mid, high; varying vec3 ray;
void main() {
  float h = dot(normalize(ray), up);
  vec3 color = mix(low, mid, smoothstep(-0.32, 0.02, h));
  gl_FragColor = vec4(mix(color, high, smoothstep(0.0, 0.55, h)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }),
  );
  const stars = new Float32Array(4500);
  const v = new THREE.Vector3();
  for (let i = 0; i < stars.length; i += 3) v.randomDirection().multiplyScalar(420).toArray(stars, i);
  const points = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(stars, 3)),
    new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, fog: false, transparent: true, opacity: 0.8 }),
  );
  const moon = new THREE.Mesh(new THREE.SphereGeometry(16, 64, 48), mat(0xdee2e6, { emissive: 0x6c757d, fog: false }));
  moon.position.set(150, 90, -300);
  scene.add(dome, points, moon);
  const { low, mid, high } = dome.material.uniforms;
  return { up, low: low.value, mid: mid.value, high: high.value, stars: points.material };
}
