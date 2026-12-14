import { mulberry32 } from "./poissonScatter.js";

// Hand-placed things to find and keep in the backpack. Their spots are
// also kept clear of trees (see the exclusions in main.js) so nothing
// ends up hidden inside a trunk.
export const FINDABLES = [
  { id: "naver", emoji: "📜", name: "Näver", desc: "Ett flak björknäver. Brinner nästan hur blött det än är.", color: 0xe8e2d0, x: 6, z: 7 },
  { id: "svamp", emoji: "🍄", name: "Kantareller", desc: "En handfull, gula som äggula.", color: 0xe0a83a, x: -11, z: -3 },
  { id: "rep", emoji: "🪢", name: "Rep", desc: "Några meter rep, blekt av sol och regn.", color: 0xb8a582, x: 15, z: -18 },
  { id: "burk", emoji: "🥫", name: "Plåtburk", desc: "Tom och rostig. Etiketten är borta.", color: 0x8d8f92, x: -19, z: 17 },
  { id: "bar", emoji: "🫐", name: "Blåbär", desc: "Mörka och söta. Någon har plockat här förut.", color: 0x3a4a8a, x: 25, z: 15 },
  { id: "kompass", emoji: "🧭", name: "Trasig kompass", desc: "Nålen snurrar och snurrar, stannar aldrig.", color: 0xc9a14a, x: -30, z: -22 },
  { id: "ljus", emoji: "🕯️", name: "Ljusstump", desc: "Ett stearinljus, nedbrunnet till hälften.", color: 0xf2ecd8, x: 12, z: 42 },
  { id: "nyckel", emoji: "🗝️", name: "Rostig nyckel", desc: "Till vad, är omöjligt att säga.", color: 0x8a5a32, x: -36, z: 30 },
];

export const PICKUP_RADIUS = 1.6;
const STICK_COUNT = 170;
const NEAR_SPAWN_STICKS = 7;
const STICK_TREE_CLEARANCE = 0.55;

// Seeded scatter of sticks on the forest floor: a handful near spawn so
// the first fire is never far away, the rest spread across the whole
// forest. Rejects spots inside a trunk or a cleared exclusion zone.
export function scatterSticks({ seed, radius, obstacles, exclusions = [] }) {
  const rng = mulberry32(seed);
  const sticks = [];
  let attempts = 0;
  while (sticks.length < STICK_COUNT && attempts < STICK_COUNT * 40) {
    attempts++;
    const nearSpawn = sticks.length < NEAR_SPAWN_STICKS;
    const angle = rng() * Math.PI * 2;
    const r = nearSpawn ? 2 + rng() * 7 : Math.sqrt(rng()) * radius;
    const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
    const rot = rng() * Math.PI * 2;
    const length = 0.7 + rng() * 0.5;
    if (exclusions.some((ex) => Math.hypot(x - ex.x, z - ex.z) < ex.radius)) continue;
    if (obstacles.some((ob) => Math.hypot(x - ob.x, z - ob.z) < ob.radius + STICK_TREE_CLEARANCE)) continue;
    sticks.push({ id: sticks.length, x, z, rot, length });
  }
  return sticks;
}

// Closest not-yet-taken entry within `radius` of the player, or null.
// `taken` is a Set of ids.
export function nearestPickup(pos, list, taken, radius = PICKUP_RADIUS) {
  let best = null, bestD = radius;
  for (const p of list) {
    if (taken.has(p.id)) continue;
    const d = Math.hypot(pos.x - p.x, pos.z - p.z);
    if (d <= bestD) { best = p; bestD = d; }
  }
  return best;
}
