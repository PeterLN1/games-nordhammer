import assert from "node:assert/strict";
import { createBody, updateBody, coldEffect, walkSpeedFactor, airCold } from "../src/core/body.js";
import { createWeather, FIRST_DRY_SPELL } from "../src/core/weather.js";

const NONE = { rain: 0, sheltered: false, fireHeat: 0, inBag: false };

// Simulate `seconds` in 0.5s steps; returns seconds until `stop` (or the cap).
function simulate(body, env, seconds, stop = () => false) {
  let t = 0;
  while (t < seconds && !stop(body)) { updateBody(body, 0.5, env); t += 0.5; }
  return t;
}

// Daytime, dry: no cold at all
{
  const b = createBody();
  simulate(b, { ...NONE, duskT: 0.1 }, 600);
  assert.equal(b.warmth, 1);
  assert.equal(airCold(0.1), 0);
}

// Dry night with nothing: runs out in roughly four minutes
{
  const t = simulate(createBody(), { ...NONE, duskT: 1 }, 2000, (b) => b.warmth <= 0);
  assert.ok(t > 180 && t < 320, `dry night took ${t}s`);
}

// Rain at night without shelter is much worse than under the tarp
{
  const wet = simulate(createBody(), { ...NONE, rain: 1, duskT: 1 }, 2000, (b) => b.warmth <= 0);
  const tarp = simulate(createBody(), { ...NONE, rain: 1, sheltered: true, duskT: 1 }, 2000, (b) => b.warmth <= 0);
  assert.ok(wet < tarp / 2, `soaked ${wet}s vs sheltered ${tarp}s`);
  const b = createBody();
  simulate(b, { ...NONE, rain: 1, sheltered: true, duskT: 1 }, 100);
  assert.equal(b.wetness, 0, "the tarp keeps you dry");
}

// A dry sleeping bag warms you up from nothing within about a minute, even at night
{
  const t = simulate(createBody({ warmth: 0 }), { ...NONE, inBag: true, duskT: 1 }, 600, (b) => b.warmth >= 1);
  assert.ok(t < 90, `bag took ${t}s`);
}

// A soaked bag in the rain doesn't save you
{
  const b = createBody({ warmth: 0.5, wetness: 1 });
  simulate(b, { ...NONE, rain: 1, inBag: true, duskT: 1 }, 300);
  assert.equal(b.warmth, 0);
}

// A fire warms and dries
{
  const b = createBody({ warmth: 0.1, wetness: 1 });
  simulate(b, { ...NONE, fireHeat: 0.6, duskT: 1 }, 90);
  assert.equal(b.warmth, 1);
  assert.equal(b.wetness, 0);
}

// Cold effects only kick in when you're actually cold
{
  assert.equal(coldEffect({ warmth: 0.8 }), 0);
  assert.ok(coldEffect({ warmth: 0 }) === 1);
  assert.equal(walkSpeedFactor({ warmth: 0.5 }), 1);
  assert.ok(walkSpeedFactor({ warmth: 0 }) < 0.6);
}

// Weather: dry at first, then rain, then dry again; intensity fades
{
  let i = 0;
  const rng = () => [0.5, 0.5, 0.5][i++ % 3];
  const w = createWeather(null, rng);
  assert.equal(w.raining, false);
  let start = null, t = 0;
  while (t < 400) { const e = w.update(1); t++; if (e === "start") { start = t; break; } }
  assert.equal(start, Math.ceil(FIRST_DRY_SPELL));
  assert.ok(w.intensity < 0.5, "rain fades in, not instantly");
  for (let k = 0; k < 10; k++) w.update(1);
  assert.equal(w.intensity, 1);
  let stopped = false;
  for (let k = 0; k < 200 && !stopped; k++) stopped = w.update(1) === "stop";
  assert.ok(stopped, "rain stops again");
  const restored = createWeather(w.toSave());
  assert.equal(restored.raining, false);
}

console.log("body.test.mjs: OK");
