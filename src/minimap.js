// A radar that turns with you, and the full planet map, drawn from the same data.
import * as THREE from 'three';
import { RADIUS } from './config.js';

export function createMap(canvas, { roads, lakes, houses }, { range, size, labels = false }) {
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const middle = size / 2;
  const radius = middle - 8;
  const limit = range / RADIUS; // angle covered from the centre to the rim
  const inverse = new THREE.Quaternion();
  const v = new THREE.Vector3();
  let spots = []; // where each house was drawn, for clicks

  // Returns [x, y, inside].
  function project(direction) {
    v.copy(direction).applyQuaternion(inverse);
    const angle = Math.acos(THREE.MathUtils.clamp(v.y, -1, 1));
    const r = Math.min(1, angle / limit) * radius;
    const flat = Math.hypot(v.x, v.z) || 1;
    return [middle + (v.x / flat) * r, middle + (v.z / flat) * r, angle < limit];
  }

  function circle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function road(points, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    let last = null;
    for (const point of points) {
      const [x, y, inside] = project(point);
      // Lines that leave the map are not joined back across it.
      if (last && (inside || last[2]) && Math.hypot(x - last[0], y - last[1]) < radius / 2) {
        ctx.moveTo(last[0], last[1]);
        ctx.lineTo(x, y);
      }
      last = [x, y, inside];
    }
    ctx.stroke();
  }

  function draw(heading, target) {
    inverse.copy(heading).invert();
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(middle, middle, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#2f4a2a';
    ctx.fillRect(0, 0, size, size);
    const unit = radius / range;
    for (const lake of lakes) {
      const [x, y, inside] = project(lake);
      if (inside) circle(x, y, Math.max(4, unit * 2.6), '#2f6f95');
    }
    ctx.lineCap = 'round';
    for (const pass of [0, 1]) {
      for (const { points, highway } of roads) {
        const width = Math.max(highway ? 7 : 5, unit * (highway ? 9 : 5));
        if (pass === 0) road(points, width + 4, '#14171f');
        else road(points, width, highway ? '#f5b700' : '#cfd4da');
      }
    }
    ctx.restore();

    spots = houses.map((house, i) => {
      const [x, y, inside] = project(house.direction);
      const chosen = house === target;
      if (!inside && !chosen) return null;
      const r = chosen ? 15 : 11;
      circle(x, y, r + 3, chosen ? '#ffd43b' : '#fff');
      circle(x, y, r, house.visited ? '#868e96' : house.place.color);
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${r + 1}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(house.visited ? '✓' : house.place.name[0], x, y + 1);
      if (labels) {
        ctx.font = '600 15px system-ui, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgb(10 12 20 / 0.9)';
        ctx.strokeText(house.place.name, x, y + r + 13);
        ctx.fillText(house.place.name, x, y + r + 13);
      }
      return { x, y, i };
    }).filter(Boolean);

    ctx.fillStyle = '#ff6b35';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(middle, middle - 17);
    ctx.lineTo(middle + 12, middle + 13);
    ctx.lineTo(middle, middle + 6);
    ctx.lineTo(middle - 12, middle + 13);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }

  // Index of the house drawn under a click, or -1.
  function pick(event) {
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * size;
    const y = ((event.clientY - box.top) / box.height) * size;
    return spots.find((spot) => Math.hypot(spot.x - x, spot.y - y) < 26)?.i ?? -1;
  }

  return { draw, pick };
}
