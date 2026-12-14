// Showers that come and go: alternating dry and rainy spells of random
// length, with `intensity` easing in and out so rain never switches on
// like a tap. Plain state ({raining, timer, intensity}) so it can be
// saved and tested; `rng` is injectable for deterministic tests.
export const FIRST_DRY_SPELL = 120;
const DRY_SPELL = [100, 200];
const RAIN_SPELL = [60, 120];
const FADE_SECONDS = 6;

function spell([lo, hi], rng) {
  return lo + rng() * (hi - lo);
}

export function createWeather(saved, rng = Math.random) {
  const state = {
    raining: !!saved?.raining,
    timer: Number.isFinite(saved?.timer) ? saved.timer : FIRST_DRY_SPELL,
    intensity: saved?.raining ? 1 : 0,
  };

  return {
    get state() { return state; },
    get raining() { return state.raining; },
    get intensity() { return state.intensity; },
    // Returns "start" / "stop" on the frame the spell changes, else null.
    update(dt) {
      let event = null;
      state.timer -= dt;
      if (state.timer <= 0) {
        state.raining = !state.raining;
        state.timer = spell(state.raining ? RAIN_SPELL : DRY_SPELL, rng);
        event = state.raining ? "start" : "stop";
      }
      const target = state.raining ? 1 : 0;
      const step = dt / FADE_SECONDS;
      state.intensity += Math.max(-step, Math.min(step, target - state.intensity));
      return event;
    },
    toSave() {
      return { raining: state.raining, timer: Math.round(state.timer) };
    },
  };
}
