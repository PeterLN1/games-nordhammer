// What the player carries: the backpack (gear chosen at the start plus
// anything found in the forest — one slot each) and an armful of wood
// (sticks picked up from the ground, logs from felled trees), counted as
// plain units since every piece burns the same.
export const BACKPACK_CAPACITY = 12;
export const ARMS_CAPACITY = 8;
export const WOOD_PER_FIRE = 3;

export function createInventory({ backpack = [], arms = 0 } = {}) {
  const items = [...backpack].slice(0, BACKPACK_CAPACITY);
  let wood = Math.max(0, Math.min(ARMS_CAPACITY, arms | 0));
  const listeners = new Set();

  function notify() {
    listeners.forEach((fn) => fn());
  }

  return {
    get items() { return items; },
    get wood() { return wood; },
    has(id) { return items.includes(id); },
    get backpackFull() { return items.length >= BACKPACK_CAPACITY; },
    get armsFull() { return wood >= ARMS_CAPACITY; },
    addItem(id) {
      if (items.length >= BACKPACK_CAPACITY) return false;
      items.push(id);
      notify();
      return true;
    },
    removeItem(id) {
      const i = items.indexOf(id);
      if (i < 0) return false;
      items.splice(i, 1);
      notify();
      return true;
    },
    // Adds up to `n` pieces of wood; returns how many actually fit.
    addWood(n = 1) {
      const added = Math.max(0, Math.min(n, ARMS_CAPACITY - wood));
      if (added > 0) { wood += added; notify(); }
      return added;
    },
    takeWood(n) {
      if (wood < n) return false;
      wood -= n;
      notify();
      return true;
    },
    // Whether a new fire can be lit right now — and if not, why, so the
    // UI can say so instead of silently hiding the option.
    fireCheck() {
      if (wood < WOOD_PER_FIRE) return { ok: false, reason: `Du behöver ${WOOD_PER_FIRE} pinnar eller vedträn` };
      if (!items.includes("tandstal")) return { ok: false, reason: "Du har inget tändstål" };
      return { ok: true };
    },
    subscribe(fn) {
      listeners.add(fn);
      fn();
      return () => listeners.delete(fn);
    },
  };
}
