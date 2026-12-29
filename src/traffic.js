// Cars that keep left, queue and stop at red lights, and pedestrians who use the zebra crossings.
import * as THREE from 'three';
import { RADIUS } from './config.js';
import { mat, chrome } from './materials.js';
import { part, box, cylinder } from './shapes.js';
import { roads, start, roadDistance } from './roads.js';
import { merged } from './signs.js';
import { makePerson } from './people.js';
import { makeAnimal } from './animals.js';

const { randFloat } = THREE.MathUtils;
const ROAD = RADIUS + 0.072; // just above the asphalt and junctions
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function carBody(points, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(...points[0]);
  for (let i = 1; i <= points.length; i++) {
    // Round every corner with a curve.
    const [x, y] = points[i % points.length];
    const [px, py] = points[i - 1];
    shape.quadraticCurveTo((px + x) / 2 + (y - py) * 0.04, (py + y) / 2 - (x - px) * 0.04, x, y);
  }
  return new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: 0.13, bevelSize: 0.08, bevelSegments: 12, curveSegments: 32 })
    .translate(0, 0, -depth / 2)
    .rotateY(-Math.PI / 2); // shape x becomes local +z, the front
}
const hull = carBody([[-1.05, 0.22], [1.05, 0.22], [1.08, 0.5], [0.95, 0.6], [-1.02, 0.66], [-1.08, 0.45]], 0.88);
const cabin = carBody([[-0.75, 0.62], [0.5, 0.6], [0.18, 1.02], [-0.6, 1.04]], 0.8);
const roof = carBody([[-0.6, 1.03], [0.18, 1.01], [0.1, 1.09], [-0.52, 1.1]], 0.76);
const tyre = new THREE.TorusGeometry(0.16, 0.085, 24, 48).rotateY(Math.PI / 2);
const WHEEL = 0.248; // centre height, so the tyre rests on the road
const hub = cylinder(0.12, 0.12, 0.14).rotateZ(Math.PI / 2);
const mirror = new THREE.SphereGeometry(0.09, 24, 16);
const arch = new THREE.TorusGeometry(0.27, 0.045, 12, 36, Math.PI).rotateY(Math.PI / 2);

function makeCar(color) {
  const g = new THREE.Group();
  const body = mat(color, { roughness: 0.3, metalness: 0.5 });
  const glass = mat(0x1c2a36, { roughness: 0.08, metalness: 0.7 });
  part(g, hull, body);
  part(g, cabin, glass);
  part(g, roof, body);
  part(g, box(0.9, 0.12, 0.12), chrome, 0, 0.3, 1.18);
  part(g, box(0.9, 0.12, 0.12), chrome, 0, 0.3, -1.18);
  part(g, box(0.5, 0.14, 0.03), mat(0x15181c), 0, 0.42, 1.2);
  for (const x of [-0.55, 0.55]) part(g, mirror, body, x, 0.72, 0.42).scale.set(0.8, 0.8, 0.5);
  for (const x of [-0.48, 0.48]) {
    for (const z of [-0.68, 0.68]) {
      part(g, arch, mat(0x15181c), x * 1.08, 0.23, z);
      part(g, tyre, 0x141414, x, WHEEL, z);
      part(g, hub, chrome, x, WHEEL, z);
    }
  }
  const brake = new THREE.MeshStandardMaterial({ color: 0x5c0a0a, emissive: 0xff2b2b, emissiveIntensity: 0.3 });
  for (const x of [-0.3, 0.3]) {
    part(g, box(0.2, 0.1, 0.04), mat(0xfff8d6, { emissive: 0xffe9a8, emissiveIntensity: 1.6 }), x, 0.45, 1.13);
    part(g, box(0.2, 0.1, 0.04), brake, x, 0.5, -1.13);
  }
  return { group: merged(g), brake };
}

const up = new THREE.Vector3();
const forward = new THREE.Vector3();
const left = new THREE.Vector3();
const delta = new THREE.Vector3();
const basis = new THREE.Matrix4();

function pose(object, position, facing, height = ROAD) {
  up.copy(position).normalize();
  forward.copy(facing).projectOnPlane(up).normalize();
  left.crossVectors(up, forward);
  object.position.copy(up).multiplyScalar(height);
  object.quaternion.setFromRotationMatrix(basis.makeBasis(left, up, forward));
}

export function buildTraffic(scene, { signals, crossings, junctions }, lowPower, heightAt, waterLevel) {
  const cars = [];
  const colors = [0xc92a2a, 0x1864ab, 0xf1f3f5, 0x212529, 0xf59f00, 0x2b8a3e, 0x868e96];

  function addCar(route) {
    const { group, brake } = makeCar(pick(colors));
    scene.add(group);
    cars.push({ group, brake, speed: 0, turn: null, position: new THREE.Vector3(), facing: new THREE.Vector3(), ...route });
  }

  // Highway rings: endless loops, both directions, spread out evenly.
  const rings = roads.filter((road) => road.highway).filter((_, i) => i % 6 === 0);
  const perLane = lowPower ? 2 : 4;
  for (const road of rings) {
    for (const way of [1, -1]) {
      for (let i = 0; i < perLane; i++) {
        const s = ((i + randFloat(0.2, 0.8)) / perLane) * Math.PI * 2 * RADIUS;
        addCar({ base: road.a, normal: road.normal, length: null, s, way, lane: pick([2.1, 4.6]), cruise: randFloat(8, 12) });
      }
    }
  }
  // Streets: drive to the end, turn round, drive back.
  const streets = roads.filter((road) => !road.highway && !road.driveway && road.length * RADIUS > 22).sort(() => Math.random() - 0.5);
  for (const road of streets.slice(0, lowPower ? 5 : 12)) {
    const length = road.length * RADIUS;
    addCar({ base: road.a, normal: road.normal, length, s: length * randFloat(0.4, 0.7), way: pick([1, -1]), lane: 1.95, cruise: randFloat(4.5, 6.5) });
  }

  const people = crossings.filter((_, i) => !lowPower || i % 2 === 0).map((crossing) => {
    const person = makePerson();
    scene.add(person.group);
    return { ...person, ...crossing, angry: 0, home: true, at: new THREE.Vector3(), spot: new THREE.Vector3(), side: pick([1, -1]), walking: false, progress: 0, wait: randFloat(1, 8), step: 0, position: new THREE.Vector3() };
  });

  // Herds of one kind, scattered over the land.
  const animals = [];
  const kinds = ['cow', 'dog', 'deer', 'sheep'];
  const dry = (d) => heightAt(d) > waterLevel + 0.3;
  for (let herd = 0; herd < (lowPower ? 8 : 16); herd++) {
    const kind = kinds[herd % kinds.length];
    let centre;
    do centre = new THREE.Vector3().randomDirection();
    while (!dry(centre) || roadDistance(centre) < 2 || roadDistance(centre) > 9);
    for (let i = 0; i < (kind === 'dog' ? 1 : 3); i++) {
      const animal = makeAnimal(kind);
      scene.add(animal.group);
      const at = centre.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(2.5 / RADIUS)).normalize();
      animals.push({ ...animal, centre, at, goal: at.clone(), rest: randFloat(0, 5), step: 0, position: at.clone().multiplyScalar(RADIUS), facing: new THREE.Vector3().randomDirection() });
    }
  }

  // Move `from` a few units along the ground towards `to`; returns the distance left.
  const towards = new THREE.Vector3();
  function advance(from, to, units, facing) {
    towards.copy(to).sub(from).projectOnPlane(from);
    const left = towards.length() * RADIUS;
    if (left < 0.01) return 0;
    facing.copy(towards).normalize();
    from.addScaledVector(facing, Math.min(units, left) / RADIUS).normalize();
    return left;
  }

  function roam(animal, dt) {
    animal.rest -= dt;
    let moving = false;
    if (animal.rest <= 0) {
      moving = advance(animal.at, animal.goal, animal.speed * dt, animal.facing) > 0.2 && dry(animal.at);
      if (!moving) {
        animal.rest = randFloat(2, 8);
        do animal.goal.copy(animal.centre).add(towards.randomDirection().multiplyScalar(6 / RADIUS)).normalize();
        while (!dry(animal.goal));
      }
    }
    animal.position.copy(animal.at).multiplyScalar(RADIUS);
    pose(animal.group, animal.at, animal.facing, RADIUS + heightAt(animal.at) + (roadDistance(animal.at) < 0 ? 0.09 : 0));
    animal.step += moving ? dt * (4 + animal.speed * 3) : 0;
    for (const leg of animal.legs) leg.mesh.rotation.x = moving ? Math.sin(animal.step) * 0.5 * leg.swing : 0;
    animal.neck.rotation.x = THREE.MathUtils.damp(animal.neck.rotation.x, moving ? 0 : 0.95, 3, dt); // graze
  }

  // A pedestrian who has been hit: thrown, lies there, gets up, chases with a stick, walks back.
  function react(person, dt, playerUp, event) {
    person.time += dt;
    let height = 0;
    let tip = 0; // 0 is upright, -PI/2 is flat on the back
    let swing = 0;

    if (person.phase === 'flying') {
      const t = Math.min(1, person.time / person.airtime);
      person.at.copy(person.from).lerp(person.land, t).normalize();
      height = 4 * person.peak * t * (1 - t) + 0.17 * t;
      tip = -t * (Math.PI * 2.5); // one full tumble, ending on the back
      swing = Math.sin(person.time * 25);
      if (t === 1) [person.phase, person.time] = ['down', 0];
    } else if (person.phase === 'down') {
      height = 0.17;
      tip = -Math.PI / 2;
      if (person.time > 1.3) [person.phase, person.time] = ['rising', 0];
    } else if (person.phase === 'rising') {
      const t = Math.min(1, person.time / 0.7);
      height = 0.17 * (1 - t);
      tip = (-Math.PI / 2) * (1 - t * t);
      if (t === 1) {
        [person.phase, person.time] = ['chase', 0];
        event('angry');
      }
    } else if (person.phase === 'beating') {
      // Stand beside the rider and swing: a slow wind-up, then a quick whack.
      advance(person.at, person.spot, 4 * dt, person.face);
      person.face.copy(playerUp).sub(person.at).projectOnPlane(person.at).normalize();
      const cycle = (person.time % 1) / 1;
      const wind = cycle < 0.65 ? Math.sin((cycle / 0.65) * (Math.PI / 2)) : Math.max(0, 1 - (cycle - 0.65) / 0.12);
      person.arm = -0.9 - wind * 2.1;
      tip = cycle < 0.65 ? -0.12 * wind : 0.3 * (1 - (cycle - 0.65) / 0.35);
      if (cycle >= 0.77 && person.hits < Math.floor(person.time) + 1) {
        person.hits++;
        event('hit');
      }
      const gone = person.at.angleTo(playerUp) * RADIUS > 4;
      if (person.hits >= 4 || gone) {
        [person.phase, person.time] = ['return', 0];
        event('done');
      }
    } else {
      const chasing = person.phase === 'chase';
      const goal = chasing ? playerUp : person.point;
      const left = advance(person.at, goal, (chasing ? 7.5 : 3) * dt, person.face);
      person.step += dt * (chasing ? 16 : 8);
      swing = Math.sin(person.step) * 0.8;
      if (chasing && left < 1.4) {
        // Step round to the rider's side, where the camera can see.
        const beside = new THREE.Vector3().crossVectors(person.face, playerUp).normalize();
        person.spot.copy(playerUp).addScaledVector(beside, 1.15 / RADIUS).normalize();
        Object.assign(person, { phase: 'beating', time: 0, hits: 0 });
        event('caught');
      } else if (chasing && person.time > 12) {
        [person.phase, person.time] = ['return', 0];
      } else if (!chasing && left < 0.3) {
        Object.assign(person, { home: true, walking: false, progress: 0, side: 1 });
      }
    }

    const armed = person.phase === 'chase' || person.phase === 'beating';
    person.weapon.visible = armed;
    person.position.copy(person.at).multiplyScalar(RADIUS);
    pose(person.group, person.at, person.face, RADIUS + heightAt(person.at) + (roadDistance(person.at) < 0 ? 0.075 : 0) + height);
    person.group.rotateX(tip);
    for (const limb of person.limbs) limb.mesh.rotation.x = swing * limb.swing;
    if (person.phase === 'chase') person.rightArm.rotation.x = -2.6 + Math.sin(person.step * 0.5) * 0.35;
    if (person.phase === 'beating') person.rightArm.rotation.x = person.arm;
  }

  function place(car) {
    const at = car.base.clone().applyAxisAngle(car.normal, car.s / RADIUS);
    const ahead = new THREE.Vector3().crossVectors(car.normal, at).multiplyScalar(car.way);
    const side = new THREE.Vector3().crossVectors(at, ahead); // left of travel
    const phi = car.turn ?? 0; // U-turn progress
    at.addScaledVector(side, (car.lane * Math.cos(phi)) / RADIUS).addScaledVector(ahead, (car.lane * Math.sin(phi)) / RADIUS).normalize();
    car.facing.copy(ahead).applyAxisAngle(at, -phi);
    car.position.copy(at).multiplyScalar(RADIUS);
    pose(car.group, at, car.facing);
  }

  // Distance to something in this car's path, or Infinity.
  function inPath(car, position) {
    delta.copy(position).sub(car.position);
    if (delta.lengthSq() > 64) return Infinity;
    const ahead = delta.dot(car.facing);
    const beside = delta.addScaledVector(car.facing, -ahead).length();
    return ahead > 0 && beside < 1 ? ahead : Infinity;
  }

  function driveCar(car, dt, player) {
    let room = inPath(car, player) - 2.2; // free road ahead
    for (const person of people) room = Math.min(room, inPath(car, person.position) - 2);
    for (const animal of animals) room = Math.min(room, inPath(car, animal.position) - 2.4);
    let blocked = Infinity;
    for (const other of cars) if (other !== car) blocked = Math.min(blocked, inPath(car, other.position) - 2.8);
    room = Math.min(room, blocked);

    const at = car.position.clone().normalize();
    for (const signal of signals) {
      if (signal.state === 'green' || signal.axis.dot(car.normal) * car.way * signal.way < 0.99) continue;
      delta.copy(signal.point).sub(at).multiplyScalar(RADIUS);
      const ahead = delta.dot(car.facing);
      // On yellow, a car already at the line carries on.
      if (ahead > (signal.state === 'yellow' ? 3 : 0.9) && ahead < 8 && delta.length() < ahead + 2.5) room = Math.min(room, ahead - 1.3);
    }

    // One car at a time in a junction, so they never drive through each other.
    for (const junction of junctions) {
      delta.copy(junction.direction).sub(at).multiplyScalar(RADIUS);
      const distance = delta.length();
      const approaching = delta.dot(car.facing) > 0;
      if (junction.holder === car) {
        junction.held += dt;
        // Let go once through, or if stuck for long.
        if ((!approaching && distance > junction.size + 1.5) || junction.held > 6) junction.holder = null;
      } else if (approaching && distance < junction.size + 4 && distance > junction.size) {
        if (junction.holder) room = Math.min(room, distance - junction.size - 1);
        else if (room > distance - junction.size) [junction.holder, junction.held] = [car, 0];
      }
    }

    const target = car.turn === null ? THREE.MathUtils.clamp(room * 1.6, 0, car.cruise) : Math.min(2, Math.max(0, room));
    const braking = target < car.speed - 0.2;
    car.speed = THREE.MathUtils.damp(car.speed, target, braking ? 7 : 1.5, dt);
    if (inPath(car, player) < 2.2) car.speed = 0; // never roll into the rider
    car.brake.emissiveIntensity = braking || car.speed < 0.2 ? 2.5 : 0.3;

    if (car.turn !== null) {
      car.turn += (car.speed / 2) * 1.6 * dt;
      if (car.turn >= Math.PI) {
        car.turn = null;
        car.way *= -1;
      }
    } else {
      car.s += car.way * car.speed * dt;
      if (car.length !== null && (car.way > 0 ? car.s > car.length - 8 : car.s < 8)) car.turn = 0;
    }
    place(car);
  }

  function walk(person, dt, clock) {
    const reach = person.half + 0.8; // from kerb to kerb
    if (!person.walking) {
      // At signals, start as soon as the light turns red.
      person.wait -= dt;
      const go = person.offset === null ? person.wait <= 0 : (clock + person.offset) % 16 >= 10 && (clock + person.offset) % 16 < 11;
      if (go) person.walking = true;
    } else {
      person.progress += (dt * (person.half > 2 ? 1.4 : 1)) / (reach * 2);
      person.step += dt * 7;
      if (person.progress >= 1) {
        person.walking = false;
        person.progress = 0;
        person.side *= -1;
        person.wait = randFloat(4, 10);
      }
    }
    const across = person.side * reach * (1 - 2 * person.progress);
    const axis = delta.crossVectors(person.point, person.normal).normalize();
    const at = person.point.clone().applyAxisAngle(axis, across / RADIUS);
    person.position.copy(at).multiplyScalar(RADIUS);
    pose(person.group, at, person.normal.clone().multiplyScalar(person.side));
    const swing = person.walking ? Math.sin(person.step) * 0.6 : 0;
    for (const limb of person.limbs) limb.mesh.rotation.x = swing * limb.swing;
  }

  cars.forEach(place);
  // Nobody starts on top of the player.
  const spawn = start.clone().multiplyScalar(RADIUS);
  for (let i = cars.length - 1; i >= 0; i--) {
    if (cars[i].position.distanceTo(spawn) < 8) scene.remove(cars.splice(i, 1)[0].group);
  }

  const player = new THREE.Vector3();
  let clock = 0;
  return {
    // `clock` matches the signal timer in roads.js.
    update(dt, playerUp, event) {
      clock += dt;
      player.copy(playerUp).multiplyScalar(RADIUS);
      for (const person of people) {
        if (person.home) walk(person, dt, clock);
        else react(person, dt, playerUp, event);
      }
      for (const animal of animals) roam(animal, dt);
      for (const car of cars) driveCar(car, dt, player);
      // Skip drawing whatever is beyond the horizon.
      for (const thing of [...cars, ...people, ...animals]) thing.group.visible = thing.position.angleTo(player) < 0.95;
    },
    // True when moving from `before` to `after` goes further into a car or a person.
    // Sends flying any pedestrian the rider runs into. Returns true if one was hit.
    bump(before, after, speed) {
      const travel = after.clone().sub(before).projectOnPlane(after).normalize();
      let hit = false;
      for (const person of people) {
        if (['flying', 'down', 'rising', 'beating'].includes(person.home ? '' : person.phase)) continue;
        delta.copy(person.position).normalize().sub(after).multiplyScalar(RADIUS);
        const distance = delta.length();
        if (distance > 1.1 || (distance > 0.6 && delta.dot(travel) <= 0)) continue;
        const from = person.position.clone().normalize();
        const force = Math.min(1, Math.abs(speed) / 18);
        const land = from.clone().addScaledVector(travel, (2 + force * 5) / RADIUS).normalize();
        // They end up facing the rider, so they fall backwards, away from the scooter.
        const face = travel.clone().negate();
        Object.assign(person, { home: false, phase: 'flying', time: 0, airtime: 0.55 + force * 0.35, peak: 0.8 + force * 1.6, from, land, face });
        person.at.copy(from);
        hit = true;
      }
      return hit;
    },
    blocks(before, after) {
      const hits = (position, size) => {
        delta.copy(position).normalize();
        return after.dot(delta) > Math.cos(size / RADIUS) && after.dot(delta) > before.dot(delta);
      };
      const nose = new THREE.Vector3();
      return cars.some((car) => [-0.65, 0, 0.65].some((z) => hits(nose.copy(car.position).addScaledVector(car.facing, z), 0.85)))
        || people.some((person) => person.home && hits(person.position, 0.55))
        || animals.some((animal) => hits(animal.position, animal.size * 0.8));
    },
  };
}
