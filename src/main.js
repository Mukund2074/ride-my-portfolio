import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WATER, heightAt, buildWorld } from './world.js';
import { RADIUS } from './config.js';
import { roads, gates, river, onHighway, roadDistance } from './roads.js';
import { makeBike } from './bike.js';
import { makeSky } from './sky.js';
import { createMap } from './minimap.js';
import { createAudio } from './audio.js';
import { createDizzy } from './dizzy.js';
import { createWeather } from './weather.js';
import { createSpeedometer } from './speedometer.js';
import { createDust, createSkidMarks } from './effects.js';
import { createStreet } from './street.js';
import { TOP_SPEED, HIGHWAY_SPEED, nextSpeed, turnRate } from './physics.js';

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const BACK = new THREE.Vector3(0, 0, 1);
const SIZE = 0.6; // scooter scale
const lowPower = matchMedia('(pointer: coarse)').matches;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9a7ba0, 30, 110);
new HDRLoader().load(`${import.meta.env.BASE_URL}textures/sky.hdr`, (hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = hdr;
});
scene.environmentIntensity = 0.7;
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);

// Bloom makes lamps and windows glow. Phones skip it to stay smooth.
let composer = null;
if (!lowPower) {
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.12, 0.3, 1.1));
  composer.addPass(new OutputPass());
}

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  composer?.setPixelRatio(renderer.getPixelRatio());
  composer?.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 75 : 58; // see more on portrait phones
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const hemisphere = new THREE.HemisphereLight(0xb6c8ff, 0x5a4632, 0.5);
scene.add(hemisphere);
const sun = new THREE.DirectionalLight(0xffc58f, 3);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, far: 120 });
sun.shadow.mapSize.setScalar(lowPower ? 1024 : 4096);
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

const sky = makeSky(scene);
const weather = createWeather(scene, { sky, sun, hemisphere });
const { houses, obstacles, animate, bumpAt, ranRed, hitsTraffic, bumpPerson } = buildWorld(scene, lowPower);
const { group: scooter, wheels, lights } = makeBike();
scooter.scale.setScalar(SIZE);
scene.add(scooter);

// A solid chevron that points towards the destination (tip at -Z).
const chevron = new THREE.Shape([[0, 0.7], [0.55, -0.35], [0, -0.08], [-0.55, -0.35]].map(([x, y]) => new THREE.Vector2(x, y)));
const arrow = new THREE.Mesh(
  new THREE.ExtrudeGeometry(chevron, { depth: 0.12, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 3 }).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0xffd43b, emissive: 0xffa200, emissiveIntensity: 0.15, roughness: 0.35, fog: false }),
);
arrow.scale.setScalar(0.6);
scene.add(arrow);

// Soft dark patch that grounds the scooter where sun shadows are too coarse.
const shade = document.createElement('canvas');
shade.width = shade.height = 128;
const pen = shade.getContext('2d');
const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
fade.addColorStop(0, 'rgb(0 0 0 / 0.55)');
fade.addColorStop(1, 'rgb(0 0 0 / 0)');
pen.fillStyle = fade;
pen.fillRect(0, 0, 128, 128);
const contact = new THREE.Mesh(
  new THREE.PlaneGeometry(1.5, 2.6).rotateX(-Math.PI / 2).translate(0, 0.06, 0),
  new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shade), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
);
scooter.add(contact);
const showSpeed = createSpeedometer(document.querySelector('#speed'), 100);

const lakes = Array.from({ length: 2500 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 2500;
  const a = i * 2.39996;
  return new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
}).filter((d) => heightAt(d) < WATER);
const mapData = {
  roads: roads.map((road) => {
    const steps = Math.ceil((road.length * RADIUS) / 1.5);
    const points = Array.from({ length: steps + 1 }, (_, i) => road.a.clone().applyAxisAngle(road.normal, (road.length * i) / steps));
    return { points, highway: road.highway };
  }),
  lakes,
  houses,
};
const radar = createMap(document.querySelector('#map'), mapData, { range: 42, size: 360 });
const planetMap = createMap(document.querySelector('#bigmap'), mapData, { range: Math.PI * RADIUS, size: 900, labels: true });

const card = document.querySelector('#card');
card.inert = true;
let street = null; // built the first time it is opened
const count = document.querySelector('#count');
const next = document.querySelector('#next');
const progress = document.querySelector('#progress');
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyL' && !e.repeat) toggleLights();
  if (e.code === 'KeyT' && !e.repeat) weather.skip();
  if (e.code === 'KeyR' && !e.repeat) rainButton.click();
  if (e.code === 'KeyM') atlas.open ? atlas.close() : openAtlas();
  if (street?.active) {
    if (e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'Enter') street.visit();
    keys.add(e.code);
    return;
  }
  if (offered && e.code === 'Enter' && !atlas.open) card.querySelector('a').click();
  if (offered && e.code === 'Escape') dismiss();
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
document.querySelector('#streetview').addEventListener('click', (e) => {
  e.currentTarget.blur();
  keys.clear();
  dismiss();
  street ??= createStreet({ onDrive: driveTo, onClose: () => keys.clear(), lowPower });
  street.scene.environment = scene.environment;
  street.scene.environmentIntensity = 0.7;
  street.open();
});

const audio = createAudio();
let lightsOn = true;
function toggleLights() {
  lightsOn = !lightsOn;
  lights(lightsOn);
  lightButton.classList.toggle('off', !lightsOn);
}
const lightButton = document.querySelector('#light');
const soundButton = document.querySelector('#sound');
lightButton.addEventListener('click', () => { lightButton.blur(); toggleLights(); });
soundButton.addEventListener('click', () => {
  soundButton.blur();
  const muted = audio.toggleMute();
  soundButton.textContent = muted ? '🔇' : '🔊';
  soundButton.classList.toggle('mute', muted);
});
// Hold-down buttons.
function setKey(element, key, down) {
  if (down && !keys.has(key)) navigator.vibrate?.(8);
  down ? keys.add(key) : keys.delete(key);
  element.classList.toggle('on', down);
}
for (const [id, key] of [['#gas', 'Gas'], ['#back', 'Back'], ['#drift', 'Drift'], ['#honk', 'Horn'], ['#horn', 'Horn']]) {
  const pedalButton = document.querySelector(id);
  pedalButton.addEventListener('pointerdown', (e) => {
    pedalButton.setPointerCapture(e.pointerId);
    setKey(pedalButton, key, true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pedalButton.addEventListener(type, () => setKey(pedalButton, key, false));
}
// Steering pad: the thumb can slide from one side to the other without lifting.
const pad = document.querySelector('#pad');
let thumb = null;
function steerTo(side) {
  for (const [id, key] of [['#left', 'Left'], ['#right', 'Right']]) setKey(pad.querySelector(id), key, side === key);
}
function slide(e) {
  if (e.pointerId !== thumb) return;
  const box = pad.getBoundingClientRect();
  steerTo(e.clientX < box.left + box.width / 2 ? 'Left' : 'Right');
}
pad.addEventListener('pointerdown', (e) => {
  thumb = e.pointerId;
  pad.setPointerCapture(thumb);
  slide(e);
});
pad.addEventListener('pointermove', slide);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  pad.addEventListener(type, (e) => {
    if (e.pointerId !== thumb) return;
    thumb = null;
    steerTo(null);
  });
}
const menuButton = document.querySelector('#menu');
menuButton.addEventListener('click', () => {
  menuButton.blur();
  menuButton.setAttribute('aria-expanded', menuButton.parentElement.classList.toggle('open'));
});
addEventListener('contextmenu', (e) => e.preventDefault()); // long presses must not open a menu

const skyButton = document.querySelector('#time');
const rainButton = document.querySelector('#rain');
skyButton.addEventListener('click', () => { skyButton.blur(); weather.skip(); });
rainButton.addEventListener('click', () => { rainButton.blur(); rainButton.classList.toggle('off', !weather.toggleRain()); });

const held = (...codes) => codes.some((c) => keys.has(c));
const heading = new THREE.Quaternion(); // where on the planet, and which way we face
const turn = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);
let speed = 0;
let guide = null; // house picked on the map
let steer = 0;
let pedal = 0;
let stunned = 0; // seconds pinned while being beaten
let dizzy = 0; // seconds of seeing sparrows afterwards
let slip = 0; // angle between where the scooter points and where it travels
let drifting = false;
let braking = false;
let rideHeight = 0;
let rideVelocity = 0;

const toast = document.querySelector('#toast');
let toastTimer;
function notify(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
}

// The house the arrow leads to: the one picked on the map, else the nearest not visited yet.
let nearest = null;
function target() {
  if (guide) return guide;
  const closest = houses.filter((h) => !h.visited).sort((a, b) => up.angleTo(a.direction) - up.angleTo(b.direction))[0];
  // Only switch when another house is clearly closer, so the arrow does not flip between two.
  if (!nearest || nearest.visited || (closest && up.angleTo(nearest.direction) - up.angleTo(closest.direction) > 6 / RADIUS)) nearest = closest;
  return nearest;
}

function visit(house) {
  house.visited = true;
  house.beacon.visible = false;
  if (guide === house) guide = null;
  const done = houses.filter((h) => h.visited).length;
  count.textContent = done;
  progress.style.setProperty('--done', done / houses.length);
  if (done === houses.length) progress.querySelector('small').textContent = 'You visited everything!';
}

let offered = null; // the house the card is about
function offer(house) {
  offered = house;
  const { name, kind, text, url, color } = house.place;
  card.style.setProperty('--accent', color);
  card.querySelector('small').textContent = kind;
  card.querySelector('h2').textContent = name;
  card.querySelector('p').textContent = text;
  card.querySelector('a').href = url;
  card.classList.add('show');
  card.inert = false;
}
function dismiss() {
  offered = null;
  card.classList.remove('show');
  card.inert = true;
}
card.querySelector('button').addEventListener('click', dismiss);

// Puts the scooter on the road in front of a house, facing its door.
function driveTo(index) {
  const house = houses[index];
  const at = house.direction.clone().lerp(gates[index], 0.65).normalize();
  const front = house.direction.clone().sub(at).projectOnPlane(at).normalize();
  heading.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(front, at), at, front.clone().negate()));
  up.copy(at);
  speed = slip = rideVelocity = 0;
  rideHeight = cameraHeight = heightAt(at);
  camera.position.copy(local(0, RADIUS + cameraHeight + 3.3, 5.5));
  camera.up.copy(up);
  guide = house;
}

// Parks at the foot of Tower Bridge, facing it.
function driveToBridge() {
  const along = new THREE.Vector3().crossVectors(river.road, river.centre).normalize();
  const a = 52 / RADIUS; // how far back from the middle of the river
  const at = river.centre.clone().multiplyScalar(Math.cos(a)).addScaledVector(along, -Math.sin(a))
    .addScaledVector(river.road, 2.6 / RADIUS).normalize();
  const front = river.centre.clone().multiplyScalar(Math.sin(a)).addScaledVector(along, Math.cos(a)).projectOnPlane(at).normalize();
  heading.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(front, at), at, front.clone().negate()));
  up.copy(at);
  speed = slip = rideVelocity = 0;
  rideHeight = cameraHeight = heightAt(at);
  camera.position.copy(local(0, RADIUS + cameraHeight + 3.3, 5.5));
  camera.up.copy(up);
  atlas.close();
}
document.querySelector('#tobridge').addEventListener('click', driveToBridge);

// Full list of places, opened from the minimap.
const atlas = document.querySelector('#atlas');
const list = atlas.querySelector('ul');
const metres = (house) => Math.round(up.angleTo(house.direction) * RADIUS);
function openAtlas() {
  if (atlas.open || street?.active) return;
  keys.clear();
  planetMap.draw(heading, target());
  list.replaceChildren(...houses.map((house) => {
    const item = document.createElement('li');
    item.style.setProperty('--accent', house.place.color);
    const go = document.createElement('button');
    go.type = 'button';
    go.title = 'Guide me there';
    const name = Object.assign(document.createElement('strong'), { textContent: `${house.visited ? '✓ ' : ''}${house.place.name}` });
    const info = Object.assign(document.createElement('small'), { textContent: `${house.place.kind} · ${metres(house)} m` });
    go.append(name, info);
    go.addEventListener('click', () => choose(house));
    const link = document.createElement('a');
    Object.assign(link, { href: house.place.url, target: '_blank', rel: 'noopener', textContent: '↗', title: `Open ${house.place.name}` });
    item.append(go, link);
    return item;
  }));
  atlas.showModal();
}
function choose(house) {
  guide = house;
  atlas.close();
}
document.querySelector('#map').addEventListener('click', openAtlas);
document.querySelector('#bigmap').addEventListener('click', (e) => {
  const i = planetMap.pick(e);
  if (i >= 0) choose(houses[i]);
});
atlas.addEventListener('close', () => keys.clear());

// Keys and touch buttons, eased into the handlebar.
function controls(dt) {
  const clamp = (value) => THREE.MathUtils.clamp(value, -1, 1);
  const throttle = clamp(held('KeyW', 'ArrowUp', 'Gas') - held('KeyS', 'ArrowDown', 'Back'));
  const brake = held('Space');
  const wanted = clamp(held('KeyA', 'ArrowLeft', 'Left') - held('KeyD', 'ArrowRight', 'Right'));
  steer = THREE.MathUtils.damp(steer, wanted, wanted ? 7 : 12, dt);
  pedal = throttle;
  return { throttle, steer, brake, drift: held('ShiftLeft', 'ShiftRight', 'Drift'), lights: lightsOn };
}

function drive(dt) {
  const { throttle, drift, brake } = controls(dt);
  drifting = drift && speed > 5 && !stunned;
  braking = (brake || throttle < -0.5) && speed > 5; // hard enough to skid
  speed = nextSpeed(speed, throttle, onHighway(up) ? HIGHWAY_SPEED : TOP_SPEED, dt, brake);
  // Drifting: the nose swings in faster than the scooter actually changes direction.
  const swing = drifting && Math.abs(steer) > 0.15 ? steer * 0.65 : 0;
  slip = THREE.MathUtils.damp(slip, swing, swing ? 4 : 5, dt);
  if (drifting) speed = Math.max(5, speed - Math.abs(slip) * 5 * dt);
  heading.multiply(turn.setFromAxisAngle(UP, turnRate(steer, speed, drifting) * dt));

  const previous = heading.clone();
  const before = up.clone();
  if (stunned) speed = slip = 0;
  if (dizzy && speed) heading.multiply(turn.setFromAxisAngle(UP, Math.sin(dizzy * 6) * 0.5 * dt)); // wobble
  heading
    .multiply(turn.setFromAxisAngle(UP, -slip))
    .multiply(turn.setFromAxisAngle(RIGHT, (-speed * dt) / RADIUS))
    .multiply(turn.setFromAxisAngle(UP, slip))
    .normalize();
  up.copy(UP).applyQuaternion(heading);

  // Block only movement that goes further into an obstacle or a lake, so we can always back out.
  const intoThing = obstacles.some(({ direction, size }) => up.dot(direction) > Math.cos(size / RADIUS) && up.dot(direction) > before.dot(direction));
  const ground = heightAt(up);
  if (bumpAt(up) > 0.05 && bumpAt(before) <= 0.05 && roadDistance(up) < 0) speed *= 0.72; // speed bump
  if (ranRed(before, up)) notify('Red light jumped!');
  const intoWater = ground < WATER + 0.15 && ground < heightAt(before);
  if (Math.abs(speed) > 1.5 && bumpPerson(before, up, speed)) {
    notify('CRASH! 💥 Run!');
    speed *= 0.45;
  }
  if (intoThing || intoWater || hitsTraffic(before, up)) {
    heading.copy(previous);
    up.copy(before);
    speed = 0;
    slip = 0;
  }

  for (const house of houses) {
    const inside = up.angleTo(house.direction) * RADIUS < 4.2;
    if (inside && !house.inside) {
      visit(house);
      offer(house);
    }
    house.inside = inside;
  }
  if (offered && up.angleTo(offered.direction) * RADIUS > 9) dismiss();
}

const dust = createDust(scene, lowPower ? 160 : 360);
const marks = createSkidMarks(scene);
const wheel = new THREE.Vector3();
const chase = new THREE.Quaternion();
let owed = 0; // fraction of a puff carried between frames

function effects(dt) {
  wheel.set(0, 0, 0.82).applyQuaternion(scooter.quaternion).multiplyScalar(SIZE).add(scooter.position);
  const spot = wheel.clone().normalize();
  const road = roadDistance(spot) < 0;
  wheel.copy(spot).multiplyScalar(RADIUS + heightAt(spot) + (road ? 0.068 : 0.04));

  const moving = atlas.open ? 0 : Math.abs(speed);
  marks.add(moving > 4 && (drifting && Math.abs(slip) > 0.12 || braking) ? wheel : null, spot);

  // Thick smoke while drifting, otherwise dust that builds with speed (sooner off the road).
  let rate = 0;
  if (drifting && Math.abs(slip) > 0.12) rate = 70;
  else if (moving > (road ? 10 : 4)) rate = (moving - (road ? 10 : 4)) * (road ? 2 : 4);
  owed += rate * dt;
  for (; owed >= 1; owed--) dust.emit(wheel, spot, drifting ? 0xd9d6d0 : road ? 0xa8a29a : 0xb08d63, drifting ? 0.5 : 0.35);
  dust.update(dt, renderer.domElement.height);
}

const circling = createDizzy(scene);
const puff = new THREE.Vector3();
const side = new THREE.Vector3();

function cloud(count, spread) {
  for (let i = 0; i < count; i++) {
    side.randomDirection().projectOnPlane(up).multiplyScalar(Math.random() * spread);
    puff.copy(scooter.position).add(side).addScaledVector(up, Math.random() * 0.7);
    dust.emit(puff, up, 0xcbb594, 0.55);
  }
}

// What the angry pedestrian is up to.
function onTrouble(name) {
  if (name === 'angry') notify('Hey!! Come back here! 😡');
  if (name === 'caught') {
    stunned = 4.5;
    speed = slip = 0;
    notify('Caught! 😵');
  }
  if (name === 'hit') {
    stunned = Math.max(stunned, 1);
    rideVelocity -= 2.2; // the scooter jolts
    cloud(26, 1.1);
    audio.thud();
    notify('THWACK! 💥');
  }
  if (name === 'done') {
    stunned = 0;
    dizzy = 6;
    notify('So dizzy… 🐦💫');
  }
}

let smoke = 0;
function trouble(dt) {
  stunned = Math.max(0, stunned - dt);
  dizzy = Math.max(0, dizzy - dt);
  smoke += stunned ? dt * 22 : 0;
  for (; smoke >= 1; smoke--) cloud(1, 1.4);
  circling(dt, stunned > 0 || dizzy > 0, scooter.position, heading, up);
}

const local = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(heading);

function placeScooter(dt) {
  const front = local(0, RADIUS, -0.47).normalize();
  const rear = local(0, RADIUS, 0.47).normalize();
  const ahead = heightAt(front) + bumpAt(front) + (roadDistance(front) < 0 ? 0.075 : 0);
  const behind = heightAt(rear) + bumpAt(rear) + (roadDistance(rear) < 0 ? 0.075 : 0);
  const height = heightAt(up);
  // A damped spring lets the body bounce as the wheels climb rocks.
  const target = (ahead + behind) / 2;
  rideVelocity += ((target - rideHeight) * 220 - rideVelocity * 16) * dt;
  rideHeight += rideVelocity * dt;
  scooter.position.copy(up).multiplyScalar(RADIUS + Math.max(rideHeight, height - 0.05));
  scooter.quaternion.copy(heading)
    .multiply(turn.setFromAxisAngle(RIGHT, Math.atan2(ahead - behind, 0.94)))
    .multiply(turn.setFromAxisAngle(BACK, steer * Math.min(1, speed / TOP_SPEED) * (0.35 + Math.abs(slip) * 0.4))); // lean into turns
  return height;
}

// The arrow's turn relative to the scooter is eased, so it never snaps.
let bearing = 0;
const aim = new THREE.Vector3();
const inverse = new THREE.Quaternion();
function pointArrow(dt) {
  const house = target();
  arrow.visible = Boolean(house);
  const name = house?.place.name ?? '';
  const distance = house ? `${metres(house)} m` : '';
  next.hidden = !house;
  const [title, range] = next.querySelectorAll('strong, em');
  if (title.textContent !== name) title.textContent = name;
  if (range.textContent !== distance) range.textContent = distance;
  if (house) next.style.setProperty('--accent', house.place.color);
  if (!house) return;
  arrow.visible = metres(house) > 12 && !stunned && !dizzy; // hidden close up and while seeing sparrows
  aim.copy(house.direction).applyQuaternion(inverse.copy(heading).invert());
  const wanted = Math.atan2(-aim.x, -aim.z);
  bearing += Math.atan2(Math.sin(wanted - bearing), Math.cos(wanted - bearing)) * (1 - Math.exp(-6 * dt));
  arrow.position.copy(up).multiplyScalar(RADIUS + cameraHeight + 2.3);
  arrow.quaternion.copy(heading).multiply(turn.setFromAxisAngle(RIGHT, 0.85)).multiply(turn.setFromAxisAngle(UP, bearing));
}

const timer = new THREE.Timer();
// Set off facing down the first street, so the view is never into a railing.
const first = roads.find((road) => !road.highway && road.a.angleTo(up) < 1e-3);
const ahead = first.b.clone().projectOnPlane(up).normalize();
heading.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(ahead, up), up, ahead.clone().negate()));
camera.position.copy(local(0, RADIUS + 3.3, 5.5));
camera.up.copy(UP);
let cameraHeight = 0;

// Lower the resolution if the device cannot keep up.
let frames = 0;
let elapsed = 0;
function adapt(dt) {
  frames++;
  elapsed += dt;
  if (elapsed < 3) return;
  const ratio = renderer.getPixelRatio();
  if (frames / elapsed < 45 && ratio > 1) {
    renderer.setPixelRatio(Math.max(1, ratio - 0.25));
    resize();
  }
  frames = elapsed = 0;
}

renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.05);
  if (street?.active) {
    const pace = street.update(dt, controls(dt));
    showSpeed(Math.abs(pace) * 3.6);
    audio.update(pace, pedal, held('KeyH', 'Horn'), street.skid);
    renderer.render(street.scene, street.camera);
    return;
  }
  if (!atlas.open) drive(dt);

  placeScooter(dt);
  showSpeed(Math.abs(speed) * 3.6);
  scene.environmentRotation.setFromQuaternion(heading);
  adapt(dt);
  pointArrow(dt);
  for (const wheel of wheels) wheel.rotation.x -= (speed * dt) / (0.37 * SIZE);
  animate(dt, up, onTrouble);
  trouble(dt);
  audio.update(atlas.open ? 0 : speed, atlas.open ? 0 : pedal, held('KeyH', 'Horn'), atlas.open ? null : braking ? 'brake' : drifting && Math.abs(slip) > 0.12 ? 'drift' : null);
  effects(dt);

  cameraHeight = THREE.MathUtils.damp(cameraHeight, heightAt(up), 3, dt);
  const ease = 1 - Math.exp(-6 * dt);
  chase.copy(heading).multiply(turn.setFromAxisAngle(UP, -slip * 0.7)); // show the drift from outside
  camera.position.lerp(new THREE.Vector3(0, RADIUS + cameraHeight + 3.3, 5.5).applyQuaternion(chase), ease);
  camera.up.lerp(up, ease).normalize();
  camera.lookAt(local(0, RADIUS + cameraHeight + 0.6, -3.5));
  sky.up.copy(up);
  weather.update(dt, scooter.position, heading);

  sun.position.copy(local(30, RADIUS + 28, 12));
  sun.target.position.copy(scooter.position);
  radar.draw(heading, target());

  if (composer) composer.render();
  else renderer.render(scene, camera);
});
