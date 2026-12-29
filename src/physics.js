// Handling shared by the planet and the street view.
import * as THREE from 'three';

export const TOP_SPEED = 13;
export const HIGHWAY_SPEED = 23;

// Engine, brakes and rolling drag give the scooter weight.
export function nextSpeed(speed, throttle, limit, dt, brake = false) {
  if (brake) speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - 20 * dt);
  else if (throttle * speed < 0) speed += throttle * 18 * dt;
  else if (throttle > 0) {
    if (speed > limit) speed -= 5 * dt; // ease off after leaving the highway
    else speed += throttle * 12 * (1 - speed / limit) * dt;
  } else if (throttle < 0) speed += throttle * 6 * dt;
  else speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - 4 * dt);
  return THREE.MathUtils.clamp(speed, -4, HIGHWAY_SPEED);
}

// Radians per second: sharp when slow, stable when fast, a little possible at a standstill.
export function turnRate(steer, speed, drifting) {
  const agility = THREE.MathUtils.lerp(2.3, 0.9, THREE.MathUtils.smoothstep(Math.abs(speed), 4, HIGHWAY_SPEED));
  const rolling = Math.max(0.4, Math.min(1, Math.abs(speed) / 2));
  return steer * agility * (drifting ? 1.35 : 1) * rolling * (speed < -0.1 ? -1 : 1);
}
