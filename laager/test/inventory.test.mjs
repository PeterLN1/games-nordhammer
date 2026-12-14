import assert from "node:assert/strict";
import { isValidLoadout, GEAR, LOADOUT_SIZE } from "../src/core/gear.js";
import { createInventory, ARMS_CAPACITY, BACKPACK_CAPACITY, WOOD_PER_FIRE } from "../src/core/inventory.js";
import { lightFire, feedFire, burnFire, isBurning, MAX_FUEL, FUEL_PER_WOOD } from "../src/core/fire.js";
import { scatterSticks, nearestPickup, FINDABLES } from "../src/world/pickups.js";

// Six gear choices, pick exactly three distinct known ones
{
  assert.equal(GEAR.length, 6);
  assert.equal(LOADOUT_SIZE, 3);
  assert.ok(isValidLoadout(["tandstal", "yxa", "gryta"]));
  assert.ok(!isValidLoadout(["tandstal", "yxa"]), "too few");
  assert.ok(!isValidLoadout(["tandstal", "yxa", "gryta", "kniv"]), "too many");
  assert.ok(!isValidLoadout(["tandstal", "tandstal", "yxa"]), "duplicates");
  assert.ok(!isValidLoadout(["tandstal", "yxa", "ficklampa"]), "unknown id");
  assert.ok(!isValidLoadout(undefined));
}

// Arms hold at most ARMS_CAPACITY pieces of wood
{
  const inv = createInventory();
  assert.equal(inv.addWood(ARMS_CAPACITY + 3), ARMS_CAPACITY);
  assert.ok(inv.armsFull);
  assert.equal(inv.addWood(1), 0);
  assert.ok(inv.takeWood(2));
  assert.equal(inv.wood, ARMS_CAPACITY - 2);
  assert.ok(!inv.takeWood(99), "can't take more than you hold");
}

// Backpack capacity
{
  const inv = createInventory({ backpack: ["kniv"] });
  for (let i = 1; i < BACKPACK_CAPACITY; i++) assert.ok(inv.addItem("x" + i));
  assert.ok(inv.backpackFull);
  assert.ok(!inv.addItem("one-too-many"));
}

// Fire needs both enough wood and the fire steel
{
  const noSteel = createInventory({ backpack: ["kniv"], arms: WOOD_PER_FIRE });
  assert.equal(noSteel.fireCheck().ok, false);
  const fewSticks = createInventory({ backpack: ["tandstal"], arms: WOOD_PER_FIRE - 1 });
  assert.equal(fewSticks.fireCheck().ok, false);
  const ready = createInventory({ backpack: ["tandstal"], arms: WOOD_PER_FIRE });
  assert.equal(ready.fireCheck().ok, true);
}

// Fuel: lights, burns down, goes out, can be fed but not overfilled
{
  const fire = lightFire(1, 2, 3);
  assert.equal(fire.fuel, 3 * FUEL_PER_WOOD);
  assert.ok(isBurning(fire));
  burnFire(fire, fire.fuel + 5);
  assert.ok(!isBurning(fire));
  assert.equal(fire.fuel, 0);
  const used = feedFire(fire, 100);
  assert.ok(fire.fuel <= MAX_FUEL);
  assert.equal(used, Math.floor(MAX_FUEL / FUEL_PER_WOOD));
  assert.equal(feedFire(fire, 5), 0, "a full fire takes no more wood");
}

// Sticks: deterministic, never inside a trunk, some near spawn
{
  const obstacles = [{ x: 3, z: 0, radius: 0.4 }, { x: -2, z: 4, radius: 0.4 }];
  const a = scatterSticks({ seed: 9, radius: 50, obstacles });
  const b = scatterSticks({ seed: 9, radius: 50, obstacles });
  assert.deepEqual(a, b);
  assert.ok(a.length > 100);
  for (const s of a) for (const ob of obstacles) assert.ok(Math.hypot(s.x - ob.x, s.z - ob.z) >= ob.radius + 0.5);
  assert.ok(a.filter((s) => Math.hypot(s.x, s.z) < 10).length >= 5, "a few sticks close to spawn");
}

// nearestPickup skips taken ones and respects the radius
{
  const list = [{ id: 1, x: 1, z: 0 }, { id: 2, x: 0.5, z: 0 }, { id: 3, x: 5, z: 0 }];
  assert.equal(nearestPickup({ x: 0, z: 0 }, list, new Set()).id, 2);
  assert.equal(nearestPickup({ x: 0, z: 0 }, list, new Set([2])).id, 1);
  assert.equal(nearestPickup({ x: 0, z: 0 }, list, new Set([1, 2])), null);
  assert.equal(new Set(FINDABLES.map((f) => f.id)).size, FINDABLES.length, "unique findable ids");
}

console.log("inventory.test.mjs: OK");
