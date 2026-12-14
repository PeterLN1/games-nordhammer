// The player's warmth and wetness, both 0..1. Nothing here can kill you
// (the game has no death by design) — being cold only makes things harder:
// the view frosts over, the camera shivers and you walk slower.
//
// Rates are per second. Tuned with a Node simulation (see test/body.test.mjs
// for the scenarios): on a dry night with nothing, warmth runs out in about
// four minutes; soaked at night, in about one.
const SOAK_SECONDS = 45;          // standing in full rain → fully soaked
const DRY_BY_FIRE_SECONDS = 35;   // right by a fire → fully dry
const DRY_IN_AIR_SECONDS = 200;   // no rain, no fire → fully dry
const NIGHT_COLD_SECONDS = 240;   // dry, at night, nothing else
const WET_CHILL_SECONDS = 300;    // soaked, in daytime
const WET_NIGHT_SECONDS = 110;    // extra loss when soaked *and* at night
const FIRE_WARM_SECONDS = 22;     // full warmth from zero, right by a big fire
const BAG_WARM_SECONDS = 50;      // full warmth from zero, in a dry sleeping bag

export const FIRE_WARM_RADIUS = 3.5;
export const COLD_THRESHOLD = 0.35;
export const FREEZING_THRESHOLD = 0.15;

// How cold the air is, from how far the day has drifted towards night
// (duskT 0..1): nothing during the day, full cold once it's dark.
export function airCold(duskT) {
  return Math.max(0, Math.min(1, (duskT - 0.3) / 0.6));
}

export function createBody(saved) {
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  return {
    warmth: Number.isFinite(saved?.warmth) ? clamp01(saved.warmth) : 1,
    wetness: Number.isFinite(saved?.wetness) ? clamp01(saved.wetness) : 0,
  };
}

// env: { rain (0..1), sheltered, fireHeat (0..1, 1 = right next to a big
// fire), inBag, duskT }
export function updateBody(body, dt, env) {
  const rain = env.sheltered ? 0 : env.rain;
  const cold = airCold(env.duskT);

  let wet = body.wetness;
  if (rain > 0.05) wet += (rain / SOAK_SECONDS) * dt;
  else wet -= dt / DRY_IN_AIR_SECONDS;
  wet -= (env.fireHeat / DRY_BY_FIRE_SECONDS) * dt;
  wet = Math.max(0, Math.min(1, wet));

  // A sleeping bag blocks most of the night cold — but only while it's
  // dry-ish; a soaked bag barely helps.
  const bagShield = env.inBag ? 0.9 * (1 - wet * 0.7) : 0;
  const loss = (cold * (1 - bagShield)) / NIGHT_COLD_SECONDS
    + wet / WET_CHILL_SECONDS
    + (cold * wet) / WET_NIGHT_SECONDS;
  const gain = env.fireHeat / FIRE_WARM_SECONDS
    + (env.inBag ? (1 - wet * 0.7) / BAG_WARM_SECONDS : 0);

  body.wetness = wet;
  body.warmth = Math.max(0, Math.min(1, body.warmth + (gain - loss) * dt));
  return body;
}

// 0..1: how badly the cold is showing — drives the frost vignette, the
// shiver and the slowdown.
export function coldEffect(body) {
  return Math.max(0, Math.min(1, (COLD_THRESHOLD - body.warmth) / COLD_THRESHOLD));
}

export function walkSpeedFactor(body) {
  return body.warmth < FREEZING_THRESHOLD ? 0.55 + (body.warmth / FREEZING_THRESHOLD) * 0.35 : 1;
}
