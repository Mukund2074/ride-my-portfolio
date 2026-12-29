// Engine, horn and tyre screech, synthesised so no sound files are needed.
export function createAudio() {
  let ctx, master, engine, growl, filter, engineGain, hornGain, screechGain, band;
  let muted = false;

  function voice(type, frequency, into) {
    const oscillator = ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    oscillator.connect(into);
    oscillator.start();
    return oscillator;
  }
  function gain(value, into = master) {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(into);
    return node;
  }

  // Browsers only allow sound after the visitor has pressed something.
  function wake() {
    if (ctx) return ctx.resume();
    ctx = new AudioContext();
    master = gain(muted ? 0 : 0.5, ctx.destination);
    engineGain = gain(0);
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.connect(engineGain);
    engine = voice('sawtooth', 55, filter);
    growl = voice('square', 27, filter);
    hornGain = gain(0);
    voice('square', 415, hornGain);
    voice('square', 523, hornGain);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1400;
    band.Q.value = 6;
    screechGain = gain(0);
    source.connect(band).connect(screechGain);
    source.start();
  }
  addEventListener('keydown', wake);
  addEventListener('pointerdown', wake);
  document.addEventListener('visibilitychange', () => (document.hidden ? ctx?.suspend() : ctx?.resume()));

  const ease = (param, value) => param.setTargetAtTime(value, ctx.currentTime, 0.06);

  return {
    // skid: 'brake', 'drift' or null
    update(speed, throttle, horn, skid) {
      if (!ctx) return;
      const revs = Math.min(1.2, Math.abs(speed) / 18);
      ease(engine.frequency, 52 + revs * 150);
      ease(growl.frequency, 26 + revs * 76);
      ease(filter.frequency, 260 + revs * 900 + Math.abs(throttle) * 300);
      ease(engineGain.gain, 0.07 + Math.abs(throttle) * 0.09 + revs * 0.05);
      ease(hornGain.gain, horn ? 0.18 : 0);
      // Braking squeals high and drops in pitch as the bike slows; drifting is lower and steadier.
      ease(band.frequency, skid === 'brake' ? 1500 + Math.abs(speed) * 90 : 1100);
      ease(screechGain.gain, skid === 'brake' ? 0.8 : skid ? 0.45 : 0);
    },
    // A dull whack.
    thud() {
      if (!ctx) return;
      const oscillator = ctx.createOscillator();
      const level = gain(0.9);
      oscillator.frequency.setValueAtTime(180, ctx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.18);
      level.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      oscillator.connect(level);
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.25);
    },
    toggleMute() {
      muted = !muted;
      if (ctx) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
}
