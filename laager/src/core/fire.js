// Campfire fuel bookkeeping, kept free of Three.js so it can be tested in
// Node. A fire is a plain {x, z, fuel} record (fuel in seconds of burn
// time) — that is also exactly what goes into the save.
export const FUEL_PER_WOOD = 45;
export const MAX_FUEL = 400;

export function lightFire(x, z, wood) {
  return { x, z, fuel: Math.min(MAX_FUEL, wood * FUEL_PER_WOOD) };
}

// Returns how many pieces were actually used (a fire can only hold so
// much fuel — extra wood stays in your arms).
export function feedFire(fire, wood) {
  const room = Math.floor((MAX_FUEL - fire.fuel) / FUEL_PER_WOOD);
  const used = Math.max(0, Math.min(wood, room));
  fire.fuel += used * FUEL_PER_WOOD;
  return used;
}

export function burnFire(fire, dt) {
  fire.fuel = Math.max(0, fire.fuel - dt);
  return fire.fuel > 0;
}

export function isBurning(fire) {
  return fire.fuel > 0;
}

// 0..1 "how big is it" — drives flame size and light strength, so a
// dying fire visibly shrinks before it goes out.
export function fireStrength(fire) {
  if (fire.fuel <= 0) return 0;
  return Math.min(1, 0.35 + fire.fuel / 160);
}
