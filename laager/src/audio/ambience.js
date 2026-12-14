// All sound here is synthesized with the Web Audio API — no audio files
// ship with this game, so there's nothing to license, fetch, or keep in
// sync with a save format. Created lazily on the first user gesture, since
// browsers block audio playback before one.
export function createAmbience() {
  let ctx = null;
  let started = false;
  let lastStepDistance = 0;

  function buildNoiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function playCrack() {
    const src = ctx.createBufferSource();
    src.buffer = buildNoiseBuffer(0.25);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 900 + Math.random() * 600;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  function scheduleDistantSound() {
    const delay = 14000 + Math.random() * 26000;
    setTimeout(() => {
      if (ctx) playCrack();
      scheduleDistantSound();
    }, delay);
  }

  function start() {
    if (started) return;
    started = true;
    ctx = new (window.AudioContext || window.webkitAudioContext)();

    // Wind/forest bed: filtered noise with a slow LFO on the cutoff so it
    // swells and fades instead of sitting at an obviously constant pitch.
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = buildNoiseBuffer(4);
    noiseSource.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.05;

    noiseSource.connect(filter).connect(windGain).connect(ctx.destination);
    noiseSource.start();

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();

    scheduleDistantSound();
  }

  function playFootstep() {
    const src = ctx.createBufferSource();
    src.buffer = buildNoiseBuffer(0.12);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 260;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  // Short filtered-noise burst — the building block of every one-shot
  // sound below (pick-ups, axe blows, striking the fire steel).
  function burst({ type = "bandpass", freq, q = 1, gain, dur, delay = 0 }) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buildNoiseBuffer(dur + 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(t);
  }

  // Campfire crackle: random tiny pops whose loudness follows how close
  // the nearest burning fire is (set every frame via setFireCloseness).
  let fireCloseness = 0;
  function scheduleCrackle() {
    setTimeout(() => {
      if (fireCloseness > 0.02) {
        burst({ freq: 1800 + Math.random() * 2500, q: 2, gain: 0.07 * fireCloseness * (0.4 + Math.random()), dur: 0.03 + Math.random() * 0.05 });
      }
      scheduleCrackle();
    }, 40 + Math.random() * 220);
  }

  // Rain: a looping band of high noise whose volume follows the weather.
  let rainGain = null;
  function startRain() {
    const src = ctx.createBufferSource();
    src.buffer = buildNoiseBuffer(3);
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 900;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 6000;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    src.connect(hp).connect(lp).connect(rainGain).connect(ctx.destination);
    src.start();
  }

  return {
    start() {
      const first = !started;
      start();
      if (first) { scheduleCrackle(); startRain(); }
    },
    // `sheltered` muffles it a little — you hear it drumming on the tarp.
    setRain(v, sheltered = false) {
      if (rainGain) rainGain.gain.setTargetAtTime(v * (sheltered ? 0.07 : 0.11), ctx.currentTime, 0.3);
    },
    playRustle() {
      burst({ type: "lowpass", freq: 1200, gain: 0.1, dur: 0.5 });
      burst({ freq: 2600, q: 0.8, gain: 0.05, dur: 0.35, delay: 0.15 });
    },
    playPickup() {
      burst({ type: "lowpass", freq: 700, gain: 0.12, dur: 0.18 });
      burst({ freq: 2400, q: 1.5, gain: 0.04, dur: 0.08, delay: 0.05 });
    },
    playChop() {
      burst({ type: "lowpass", freq: 320, gain: 0.35, dur: 0.2 });
      burst({ freq: 1300, q: 3, gain: 0.12, dur: 0.1 });
    },
    playTreeFall() {
      burst({ freq: 900, q: 2, gain: 0.15, dur: 0.6 });
      burst({ type: "lowpass", freq: 180, gain: 0.5, dur: 1.2, delay: 0.7 });
    },
    playStrike() {
      for (let i = 0; i < 3; i++) burst({ type: "highpass", freq: 4500, gain: 0.08, dur: 0.06, delay: i * 0.14 });
      burst({ type: "lowpass", freq: 500, gain: 0.25, dur: 0.9, delay: 0.45 });
    },
    setFireCloseness(v) { fireCloseness = v; },
    // Call every frame with the player's total distance walked — fires a
    // footstep each time another ~0.85m has passed, silent while standing
    // still since distance simply stops accumulating.
    onDistanceWalked(totalDistance) {
      if (!ctx) return;
      if (totalDistance - lastStepDistance >= 0.85) {
        lastStepDistance = totalDistance;
        playFootstep();
      }
    },
  };
}
