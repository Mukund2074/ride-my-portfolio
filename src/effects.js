// Dust and tyre smoke, plus the rubber marks left on the ground.
import * as THREE from 'three';

export function createDust(scene, total = 320) {
  const position = new Float32Array(total * 3);
  const color = new Float32Array(total * 3);
  const size = new Float32Array(total);
  const alpha = new Float32Array(total);
  const geometry = new THREE.BufferGeometry();
  for (const [name, array, items] of [['position', position, 3], ['tint', color, 3], ['size', size, 1], ['alpha', alpha, 1]]) {
    geometry.setAttribute(name, new THREE.BufferAttribute(array, items).setUsage(THREE.DynamicDrawUsage));
  }
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { scale: { value: 500 } },
    vertexShader: `uniform float scale; attribute float size; attribute float alpha; attribute vec3 tint; varying float vAlpha; varying vec3 vTint;
void main() {
  vAlpha = alpha; vTint = tint;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * scale / -p.z;
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: `varying float vAlpha; varying vec3 vTint;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  gl_FragColor = vec4(vTint, vAlpha * (1.0 - d * d));
  #include <colorspace_fragment>
}`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  const puffs = Array.from({ length: total }, () => ({ age: 1, life: 1, velocity: new THREE.Vector3(), strength: 0 }));
  const shade = new THREE.Color();
  const jitter = new THREE.Vector3();
  let next = 0;

  return {
    emit(at, up, hex, strength) {
      const puff = puffs[next];
      at.toArray(position, next * 3);
      shade.set(hex).toArray(color, next * 3);
      puff.velocity.copy(up).multiplyScalar(0.25 + Math.random() * 0.35).add(jitter.randomDirection().multiplyScalar(0.35));
      puff.age = 0;
      puff.life = 1.2 + Math.random() * 0.9;
      puff.strength = strength;
      next = (next + 1) % total;
    },
    update(dt, pixelHeight) {
      material.uniforms.scale.value = pixelHeight * 0.8;
      puffs.forEach((puff, i) => {
        puff.age += dt;
        const t = puff.age / puff.life;
        alpha[i] = t < 1 ? puff.strength * (1 - t) * Math.min(1, t * 8) : 0;
        if (t >= 1) return;
        size[i] = 0.25 + t * 1.5;
        position[i * 3] += puff.velocity.x * dt;
        position[i * 3 + 1] += puff.velocity.y * dt;
        position[i * 3 + 2] += puff.velocity.z * dt;
      });
      for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
    },
  };
}

// A trail of dark strips. The oldest are reused once the buffer is full.
export function createSkidMarks(scene, total = 900) {
  const position = new Float32Array(total * 6 * 3);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x08080a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6 }));
  mesh.frustumCulled = false;
  scene.add(mesh);

  const last = new THREE.Vector3();
  const side = new THREE.Vector3();
  const corners = [0, 1, 2, 3].map(() => new THREE.Vector3());
  let drawing = false;
  let next = 0;

  return {
    // Call every frame with the tyre's contact point, or null when it is not skidding.
    add(at, up, width = 0.11) {
      if (!at) {
        drawing = false;
        return;
      }
      if (drawing && at.distanceTo(last) < 0.12) return;
      if (drawing) {
        side.copy(at).sub(last).cross(up).setLength(width / 2);
        const [a, b, c, d] = corners;
        a.copy(last).add(side);
        b.copy(last).sub(side);
        c.copy(at).add(side);
        d.copy(at).sub(side);
        [a, b, c, c, b, d].forEach((v, i) => v.toArray(position, next * 18 + i * 3));
        geometry.attributes.position.needsUpdate = true;
        next = (next + 1) % total;
      }
      last.copy(at);
      drawing = true;
    },
  };
}
