// Dial gauge drawn in SVG. The needle sweeps 270 degrees from 0 to `max` km/h.
export function createSpeedometer(svg, max) {
  const needle = svg.querySelector('.needle');
  const value = svg.querySelector('.value');
  const marks = svg.querySelector('.marks');
  for (let i = 0; i <= 20; i++) {
    const long = i % 5 === 0;
    marks.insertAdjacentHTML('beforeend', `<line x1="0" y1="${long ? -36 : -40}" x2="0" y2="-44" stroke-width="${long ? 2 : 1}" transform="rotate(${-135 + i * 13.5})"/>`);
  }
  const arc = svg.querySelector('.arc');
  return (kmh) => {
    arc.setAttribute('stroke-dasharray', `${(Math.min(kmh, max) / max) * 270} 360`);
    needle.setAttribute('transform', `rotate(${-135 + (Math.min(kmh, max) / max) * 270})`);
    value.textContent = Math.round(kmh);
  };
}
