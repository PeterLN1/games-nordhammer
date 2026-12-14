// The six things the player can choose to bring into the forest. Only
// three fit — the choice is made once, on the packing screen at the start
// of a new game, and saved with the rest of the run.
export const GEAR = [
  { id: "tandstal", emoji: "🔥", name: "Tändstål", desc: "Gnistor nog att tända en eld, om du har något att elda med." },
  { id: "tarp", emoji: "⛺", name: "Tarp", desc: "En presenning att spänna upp mot regnet." },
  { id: "sovsack", emoji: "🛌", name: "Sovsäck", desc: "Håller kylan borta när natten kommer." },
  { id: "kniv", emoji: "🔪", name: "Kniv", desc: "För att tälja och tillverka saker." },
  { id: "yxa", emoji: "🪓", name: "Yxa", desc: "Fäller träd. Ett träd blir en famn ved." },
  { id: "gryta", emoji: "🍲", name: "Gryta", desc: "Att laga mat i, över en eld." },
];

export const LOADOUT_SIZE = 3;

const GEAR_IDS = new Set(GEAR.map((g) => g.id));

export function gearById(id) {
  return GEAR.find((g) => g.id === id) ?? null;
}

// A loadout is valid when it is exactly LOADOUT_SIZE distinct, known gear ids.
export function isValidLoadout(ids) {
  if (!Array.isArray(ids) || ids.length !== LOADOUT_SIZE) return false;
  if (new Set(ids).size !== ids.length) return false;
  return ids.every((id) => GEAR_IDS.has(id));
}
