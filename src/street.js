// Street view: every house in one straight queue, two by two, facing each other.
import * as THREE from 'three';
import { places } from './places.js';
import { makeHouse, makePine, makeBroadleaf, makeLamp } from './models.js';
import { makeBadge } from './icons.js';
import { makeSign, merged } from './signs.js';
import { makeSky } from './sky.js';
import { asphalt, paving } from './roads.js';
import { texture } from './materials.js';
import { makeBike } from './bike.js';
import { createDust, createSkidMarks } from './effects.js';
import { TOP_SPEED, nextSpeed, turnRate } from './physics.js';

const GAP = 11; // distance between pairs
const pairs = Math.ceil(places.length / 2);

export function createStreet({ onDrive, onClose, lowPower }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1000);
  scene.fog = new THREE.Fog(0x9a7ba0, 35, 100);
  makeSky(scene);
  scene.add(new THREE.HemisphereLight(0xb6c8ff, 0x5a4632, 0.8));
  const sun = new THREE.DirectionalLight(0xffc58f, 2.6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, far: 90 });
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  const length = pairs * GAP + 60;
  const middle = -((pairs - 1) * GAP) / 2;
  function strip(width, x, y, map, repeatX, repeatY) {
    map.repeat.set(repeatX, repeatY);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
    mesh.position.set(x, y, middle);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const grass = texture('grass');
  strip(120, 0, -0.02, grass, 24, length / 5);
  strip(5.2, 0, 0, asphalt([[0.05, '#e9ecef'], [0.5, '#f5b700', true], [0.95, '#e9ecef']]), 1, length / 5);
  for (const side of [-1, 1]) strip(1.6, side * 3.4, 0.05, paving(), 1, length / 1.6);

  const badges = [];
  places.forEach((place, i) => {
    const side = i % 2 ? 1 : -1;
    const z = -Math.floor(i / 2) * GAP;
    const house = merged(makeHouse(place.color));
    house.position.set(side * 8, 0, z);
    house.rotation.y = (-side * Math.PI) / 2; // door faces the street
    const sign = makeSign(place);
    sign.position.set(side * 6, 4.3, z);
    const badge = makeBadge(place);
    badge.position.set(side * 6, 5.9, z);
    badge.scale.setScalar(0.8);
    badges.push(badge);
    scene.add(house, sign, badge);
  });

  const trees = [merged(makePine()), merged(makeBroadleaf(0x6a9a2c)), merged(makeBroadleaf(0xc98a2b))];
  const lamp = merged(makeLamp());
  for (let i = -1; i <= pairs; i++) {
    const z = -i * GAP + GAP / 2;
    for (const side of [-1, 1]) {
      const post = lamp.clone();
      post.position.set(side * 4.6, 0, z);
      const tree = trees[(i + 3 + (side > 0 ? 1 : 0)) % trees.length].clone();
      tree.position.set(side * 12, 0, z);
      scene.add(post, tree);
    }
  }

  const { group: scooter, wheels, lights } = makeBike();
  scooter.scale.setScalar(0.6);
  scooter.rotation.order = 'YXZ';
  scene.add(scooter);
  const dust = createDust(scene, lowPower ? 100 : 220);
  const marks = createSkidMarks(scene, 500);
  const up = new THREE.Vector3(0, 1, 0);
  const wheel = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let speed = 0, yaw = 0, slip = 0, owed = 0, skidding = null;

  const panel = document.querySelector('#street');
  const cards = panel.querySelector('#cards');
  let index = -1;
  let clock = 0;

  function show(next) {
    if (next === index) return;
    index = next;
    panel.querySelector('#page').textContent = `${index + 1} / ${pairs}`;
    cards.replaceChildren(...places.slice(index * 2, index * 2 + 2).map((place, offset) => {
      const card = document.createElement('article');
      card.style.borderTopColor = place.color;
      const title = Object.assign(document.createElement('strong'), { textContent: place.name });
      const kind = Object.assign(document.createElement('small'), { textContent: place.kind });
      const link = Object.assign(document.createElement('a'), { href: place.url, target: '_blank', rel: 'noopener', textContent: 'Visit ↗' });
      const drive = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Find on planet' });
      drive.addEventListener('click', () => {
        close();
        onDrive(index * 2 + offset);
      });
      card.append(title, kind, link, drive);
      return card;
    }));
  }

  // Parks the scooter just before a pair of houses.
  function park(pair) {
    const to = THREE.MathUtils.clamp(pair, 0, pairs - 1);
    scooter.position.set(-1.3, 0.005, -to * GAP + 5);
    speed = yaw = slip = 0;
    camera.position.set(0, 3.5, scooter.position.z + 8);
    show(to);
  }
  park(0);

  function close() {
    panel.hidden = true;
    onClose();
  }

  panel.querySelector('#prev').addEventListener('click', (e) => { e.currentTarget.blur(); park(index - 1); });
  panel.querySelector('#forward').addEventListener('click', (e) => { e.currentTarget.blur(); park(index + 1); });
  panel.querySelector('#exit').addEventListener('click', close);
  addEventListener('keydown', (e) => {
    if (!panel.hidden && e.code === 'Escape') close();
  });

  function drive(dt, { throttle, steer, drift, brake }) {
    const drifting = drift && speed > 5;
    speed = nextSpeed(speed, throttle, TOP_SPEED, dt, brake);
    const swing = drifting && Math.abs(steer) > 0.15 ? steer * 0.65 : 0;
    slip = THREE.MathUtils.damp(slip, swing, swing ? 4 : 5, dt);
    yaw += turnRate(steer, speed, drifting) * dt;
    const { position } = scooter;
    position.x -= Math.sin(yaw - slip) * speed * dt;
    position.z -= Math.cos(yaw - slip) * speed * dt;
    // Stay between the lamp posts and on the street.
    const x = THREE.MathUtils.clamp(position.x, -4.2, 4.2);
    const z = THREE.MathUtils.clamp(position.z, -(pairs - 1) * GAP - 12, 12);
    if (x !== position.x || z !== position.z) speed *= 0.9;
    position.x = x;
    position.z = z;
    scooter.rotation.set(0, yaw, steer * Math.min(1, speed / TOP_SPEED) * 0.4);
    for (const part of wheels) part.rotation.x -= (speed * dt) / 0.2;

    const braking = (brake || throttle < -0.5) && speed > 5;
    skidding = braking ? 'brake' : drifting && Math.abs(slip) > 0.12 ? 'drift' : null;
    const skid = Boolean(skidding);
    wheel.set(position.x + Math.sin(yaw) * 0.5, 0.07, position.z + Math.cos(yaw) * 0.5);
    marks.add(skid ? wheel : null, up);
    owed += (skid ? 70 : Math.max(0, Math.abs(speed) - 9) * 3) * dt;
    for (; owed >= 1; owed--) dust.emit(wheel, up, skid ? 0xd9d6d0 : 0xa8a29a, skid ? 0.5 : 0.35);
    dust.update(dt, innerHeight * Math.min(devicePixelRatio, 2));
  }

  return {
    scene,
    camera,
    get skid() {
      return skidding;
    },
    get active() {
      return !panel.hidden;
    },
    open() {
      panel.hidden = false;
    },
    // Opens the house on the side the scooter is on.
    visit() {
      cards.querySelectorAll('a')[scooter.position.x > 0 ? 1 : 0]?.click();
    },
    // Returns the speed, for the speedometer.
    update(dt, input) {
      clock += dt;
      drive(dt, input);
      lights(input.lights);
      show(THREE.MathUtils.clamp(Math.round(-scooter.position.z / GAP), 0, pairs - 1));
      const portrait = innerWidth < innerHeight;
      camera.aspect = innerWidth / innerHeight;
      camera.fov = portrait ? 78 : 58;
      camera.updateProjectionMatrix();
      const back = portrait ? 8 : 6;
      const facing = yaw - slip * 0.6;
      goal.set(scooter.position.x + Math.sin(facing) * back, portrait ? 4.2 : 3.3, scooter.position.z + Math.cos(facing) * back);
      camera.position.lerp(goal, 1 - Math.exp(-6 * dt));
      camera.lookAt(scooter.position.x - Math.sin(facing) * 5, 1.6, scooter.position.z - Math.cos(facing) * 5);
      sun.position.set(14, 28, scooter.position.z + 6);
      sun.target.position.set(0, 0, scooter.position.z - 12);
      badges.forEach((badge, i) => { badge.rotation.y = clock * 1.1 + i; });
      return speed;
    },
  };
}
