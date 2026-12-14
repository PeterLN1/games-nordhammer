import * as THREE from "three";
import { PALETTE } from "./core/palette.js";
import { createJournal } from "./core/journal.js";
import { loadSave, writeSave, clearSave } from "./core/save.js";
import { buildGround, terrainHeight } from "./world/terrain.js";
import { buildForest } from "./world/forest.js";
import { buildFireflies } from "./world/fireflies.js";
import { createAtmosphere } from "./world/atmosphere.js";
import { LANDMARKS, checkDiscoveries } from "./world/landmarks.js";
import { buildLandmarkVisuals } from "./world/landmarkVisuals.js";
import { EXIT_POS, distanceToExit, hasReachedExit } from "./world/exit.js";
import { createPlayerCamera } from "./player/camera.js";
import { createControls } from "./player/controls.js";
import { createAmbience } from "./audio/ambience.js";
import { GEAR, LOADOUT_SIZE, gearById, isValidLoadout } from "./core/gear.js";
import { createInventory, BACKPACK_CAPACITY, ARMS_CAPACITY, WOOD_PER_FIRE } from "./core/inventory.js";
import { lightFire, feedFire, burnFire, isBurning, fireStrength, MAX_FUEL, FUEL_PER_WOOD } from "./core/fire.js";
import { FINDABLES, scatterSticks, nearestPickup } from "./world/pickups.js";
import { buildStickVisuals, buildFindableVisuals, buildArmsView } from "./world/pickupVisuals.js";
import { buildCampfire } from "./world/campfire.js";
import { createWeather } from "./core/weather.js";
import { createBody, updateBody, coldEffect, walkSpeedFactor, FIRE_WARM_RADIUS, COLD_THRESHOLD, FREEZING_THRESHOLD } from "./core/body.js";
import { buildRain } from "./world/rain.js";
import { buildTarp } from "./world/tarp.js";

/* ---------------------------------------------------------------------
   Trapped in the Forest! — förstapersons atmosfärisk walking sim.
   Inget hot, ingen död: bara en tät, disorienterande skog, spridda
   textfragment att hitta, och en väg ut någonstans därute.
--------------------------------------------------------------------- */

const FOREST_SEED = 1337;
const PLAY_BOUNDS = 62;
const EXIT_GLOW_START_DIST = 26;
const AUTOSAVE_INTERVAL = 10;

const container = document.getElementById("app");
const hint = document.getElementById("hint");
const fpsEl = document.getElementById("fps");
const fragmentCountEl = document.getElementById("fragmentCount");
const journalToggleBtn = document.getElementById("journalToggle");
const journalOverlay = document.getElementById("journalOverlay");
const journalList = document.getElementById("journalList");
const journalCloseBtn = document.getElementById("journalClose");
const discoveryToastEl = document.getElementById("discoveryToast");
const endingOverlay = document.getElementById("endingOverlay");
const endingContinueBtn = document.getElementById("endingContinue");
const endingRestartBtn = document.getElementById("endingRestart");
const bagToggleBtn = document.getElementById("bagToggle");
const bagCountEl = document.getElementById("bagCount");
const armsPillEl = document.getElementById("armsPill");
const armsCountEl = document.getElementById("armsCount");
const bagOverlay = document.getElementById("bagOverlay");
const bagSubEl = document.getElementById("bagSub");
const bagListEl = document.getElementById("bagList");
const bagDetailEl = document.getElementById("bagDetail");
const bagArmsEl = document.getElementById("bagArms");
const bagCloseBtn = document.getElementById("bagClose");
const packOverlay = document.getElementById("packOverlay");
const gearGridEl = document.getElementById("gearGrid");
const packDoneBtn = document.getElementById("packDone");
const actionsEl = document.getElementById("actions");
const infoToastEl = document.getElementById("infoToast");
const warmthFillEl = document.getElementById("warmthFill");
const wetFillEl = document.getElementById("wetFill");
const statusChipEl = document.getElementById("statusChip");
const frostEl = document.getElementById("frost");

const FIRE_REACH = 2.4;       // how close you need to be to feed a fire
const FIRE_MIN_SPACING = 3;   // no new fire right next to an existing one
const CHOP_REACH = 1.15;      // distance from trunk edge to swing an axe
const CHOPS_TO_FELL = 4;
const WOOD_PER_TREE = 5;
const RAIN_FIRE_BURN = 2.5;   // an unsheltered fire burns this much faster in full rain
const BAG_EYE_OFFSET = -1.25; // lying down in the sleeping bag
const SIT_EYE_OFFSET = -0.8;  // sitting: eyes at ~0.85 m, under even the low edge of the tarp

// ---------- renderer / scene / camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 120);

// ---------- world ----------
const atmosphere = createAtmosphere(scene, PALETTE);
buildGround(scene, PALETTE);

const exclusions = [
  { x: 0, z: 0, radius: 4 },
  { x: EXIT_POS.x, z: EXIT_POS.z, radius: 5 },
  ...LANDMARKS.map((lm) => ({ x: lm.x, z: lm.z, radius: 2.2 })),
  ...FINDABLES.map((f) => ({ x: f.x, z: f.z, radius: 1.4 })),
];
const { obstacles: treeObstacles, updateWind, fellTree } = buildForest(scene, PALETTE, { seed: FOREST_SEED, exclusions });
// Campfires are appended to the same obstacle list later; only the first
// TREE_COUNT entries are trees (and can be chopped).
const TREE_COUNT = treeObstacles.length;
const fireflies = buildFireflies(scene, PALETTE, FOREST_SEED ^ 0x51ed);
const landmarkVisuals = buildLandmarkVisuals(scene, PALETTE);

const exitMarker = new THREE.Mesh(
  new THREE.CylinderGeometry(0.05, 0.4, 2.4, 8),
  new THREE.MeshStandardMaterial({ color: PALETTE.exitGlow, emissive: PALETTE.exitGlow, emissiveIntensity: 1.2, flatShading: true })
);
exitMarker.position.set(EXIT_POS.x, terrainHeight(EXIT_POS.x, EXIT_POS.z) + 1.2, EXIT_POS.z);
scene.add(exitMarker);
atmosphere.exitGlow.position.set(EXIT_POS.x, terrainHeight(EXIT_POS.x, EXIT_POS.z) + 1.5, EXIT_POS.z);

// ---------- journal / save ----------
const saved = loadSave();
const journal = createJournal(saved?.discoveredIds);
journal.discovered.forEach((id) => landmarkVisuals.hide(id));

// ---------- carried things, pickups, fires ----------
// A save from before the packing screen existed has no loadout: such a
// player keeps their discoveries but gets to pack a bag before going on.
let loadout = isValidLoadout(saved?.loadout) ? saved.loadout : null;
const inventory = createInventory({
  backpack: loadout ? (saved.backpack ?? loadout) : [],
  arms: loadout ? saved.arms ?? 0 : 0,
});

const takenSticks = new Set(saved?.takenSticks ?? []);
const takenFinds = new Set(saved?.takenFinds ?? []);
const felledTrees = new Set(saved?.felledTrees ?? []);
felledTrees.forEach((i) => fellTree(i));

const sticks = scatterSticks({
  seed: FOREST_SEED ^ 0x5717c,
  radius: PLAY_BOUNDS - 2,
  obstacles: treeObstacles,
  exclusions: [{ x: EXIT_POS.x, z: EXIT_POS.z, radius: 4 }, ...LANDMARKS.map((lm) => ({ x: lm.x, z: lm.z, radius: 1.2 }))],
});
const stickVisuals = buildStickVisuals(scene, sticks, takenSticks);
const findableVisuals = buildFindableVisuals(scene, FINDABLES, takenFinds);

const campfires = [];
function addCampfire(fire) {
  const view = buildCampfire(scene, fire);
  const obstacle = { x: fire.x, z: fire.z, radius: 0.45 };
  treeObstacles.push(obstacle);
  campfires.push(view);
  return view;
}
for (const f of saved?.fires ?? []) {
  if (Number.isFinite(f?.x) && Number.isFinite(f?.z)) addCampfire({ x: f.x, z: f.z, fuel: Math.max(0, Math.min(MAX_FUEL, +f.fuel || 0)) });
}

// ---------- weather, body, tarp ----------
const weather = createWeather(saved?.weather);
const body = createBody(saved?.body);
const rain = buildRain(scene);
let tarp = null; // { x, z, rot, view }
function pitchTarpAt(x, z, rot) {
  tarp = { x, z, rot, view: buildTarp(scene, { x, z, rot }) };
}
if (loadout && saved?.tarp && Number.isFinite(saved.tarp.x) && Number.isFinite(saved.tarp.z)) {
  pitchTarpAt(saved.tarp.x, saved.tarp.z, +saved.tarp.rot || 0);
}
// Time of day carries over between visits (only for a run that has
// actually started — the packing screen always opens on a fresh day).
if (loadout && Number.isFinite(saved?.dayElapsed)) atmosphere.setElapsed(saved.dayElapsed);
let inBag = false;
let sitting = false;
let eyeOffset = 0;

// The whole run's state goes through this one function — a separate
// ad-hoc writeSave somewhere else would silently drop whatever it didn't
// know about on the next autosave. endingShown is declared further down
// but saveGame() only ever runs after that.
function saveGame() {
  writeSave({
    discoveredIds: [...journal.discovered],
    reachedExit: endingShown,
    loadout,
    backpack: inventory.items,
    arms: inventory.wood,
    takenSticks: [...takenSticks],
    takenFinds: [...takenFinds],
    felledTrees: [...felledTrees],
    dayElapsed: Math.round(atmosphere.elapsed),
    weather: weather.toSave(),
    body: { warmth: +body.warmth.toFixed(3), wetness: +body.wetness.toFixed(3) },
    tarp: tarp ? { x: +tarp.x.toFixed(2), z: +tarp.z.toFixed(2), rot: +tarp.rot.toFixed(3) } : null,
    fires: campfires.map((c) => ({ x: +c.fire.x.toFixed(2), z: +c.fire.z.toFixed(2), fuel: Math.round(c.fire.fuel) })),
  });
}

function updateFragmentCount() {
  fragmentCountEl.textContent = `${journal.discovered.size}/${LANDMARKS.length}`;
}
journal.subscribe(updateFragmentCount);

function renderJournalList() {
  journalList.innerHTML = "";
  if (journal.discovered.size === 0) {
    journalList.innerHTML = '<p class="journal-empty">Inget hittat än.</p>';
    return;
  }
  for (const lm of LANDMARKS) {
    if (!journal.has(lm.id)) continue;
    const p = document.createElement("p");
    p.textContent = lm.text;
    journalList.appendChild(p);
  }
}

journalToggleBtn.addEventListener("click", () => {
  renderJournalList();
  journalOverlay.classList.remove("hidden");
});
journalCloseBtn.addEventListener("click", () => journalOverlay.classList.add("hidden"));

// ---------- backpack ----------
const ALL_ITEMS = [...GEAR, ...FINDABLES];
const itemById = (id) => ALL_ITEMS.find((it) => it.id === id);
let bagSelected = null;

function renderBag() {
  bagSubEl.textContent = `${inventory.items.length} av ${BACKPACK_CAPACITY} platser används. Tryck på en sak för att läsa om den.`;
  bagListEl.innerHTML = "";
  for (let i = 0; i < BACKPACK_CAPACITY; i++) {
    const id = inventory.items[i];
    const slot = document.createElement("button");
    slot.className = "bag-slot" + (id ? "" : " empty") + (id && id === bagSelected ? " active" : "");
    if (id) {
      const it = itemById(id);
      slot.textContent = it?.emoji ?? "?";
      slot.title = it?.name ?? id;
      slot.addEventListener("click", () => { bagSelected = id; renderBag(); });
    } else {
      slot.disabled = true;
    }
    bagListEl.appendChild(slot);
  }
  const sel = bagSelected && itemById(bagSelected);
  bagDetailEl.innerHTML = "";
  if (sel) {
    const b = document.createElement("b");
    b.textContent = `${sel.emoji} ${sel.name}`;
    bagDetailEl.append(b, sel.desc);
  }
  const w = inventory.wood;
  bagArmsEl.textContent = w === 0
    ? "Famnen är tom."
    : `I famnen: ${w} ${w === 1 ? "bit" : "bitar"} ved (plats för ${ARMS_CAPACITY}).`;
}

function updateCarryHud() {
  bagCountEl.textContent = `${inventory.items.length}/${BACKPACK_CAPACITY}`;
  armsCountEl.textContent = `${inventory.wood}/${ARMS_CAPACITY}`;
  armsPillEl.classList.toggle("empty", inventory.wood === 0);
  armsView.setCount(inventory.wood);
}

bagToggleBtn.addEventListener("click", () => {
  bagSelected = bagSelected && inventory.has(bagSelected) ? bagSelected : inventory.items[0] ?? null;
  renderBag();
  bagOverlay.classList.remove("hidden");
});
bagCloseBtn.addEventListener("click", () => bagOverlay.classList.add("hidden"));

let infoToastTimer = null;
function showInfo(text) {
  infoToastEl.textContent = text;
  infoToastEl.classList.add("show");
  clearTimeout(infoToastTimer);
  infoToastTimer = setTimeout(() => infoToastEl.classList.remove("show"), 2200);
}

let discoveryToastTimer = null;
function showDiscoveryToast(text) {
  discoveryToastEl.textContent = text;
  discoveryToastEl.classList.add("show");
  clearTimeout(discoveryToastTimer);
  discoveryToastTimer = setTimeout(() => discoveryToastEl.classList.remove("show"), 5000);
}

// ---------- player / controls / audio ----------
const playerCam = createPlayerCamera(camera, { x: 0, z: 0 });
scene.add(camera); // so the armful of wood (a child of the camera) is rendered
const armsView = buildArmsView(camera, ARMS_CAPACITY);
inventory.subscribe(updateCarryHud);
const controls = createControls(renderer.domElement, {
  onLook(dx, dy) { playerCam.applyLook(dx, dy); },
});
const ambience = createAmbience();
renderer.domElement.addEventListener("pointerdown", () => ambience.start(), { once: true });
window.addEventListener("keydown", () => ambience.start(), { once: true });

let hintHidden = false;
let endingShown = saved?.reachedExit ?? false;
if (endingShown) endingOverlay.classList.remove("hidden");

// ---------- packing screen ----------
const picked = new Set();
function renderPacking() {
  gearGridEl.innerHTML = "";
  for (const g of GEAR) {
    const card = document.createElement("button");
    const isPicked = picked.has(g.id);
    card.className = "gear-card" + (isPicked ? " selected" : "") + (!isPicked && picked.size >= LOADOUT_SIZE ? " locked" : "");
    card.innerHTML = `<div class="g-emoji"></div><div class="g-name"></div><div class="g-desc"></div>`;
    card.querySelector(".g-emoji").textContent = g.emoji;
    card.querySelector(".g-name").textContent = g.name;
    card.querySelector(".g-desc").textContent = g.desc;
    card.addEventListener("click", () => {
      if (picked.has(g.id)) picked.delete(g.id);
      else if (picked.size < LOADOUT_SIZE) picked.add(g.id);
      renderPacking();
    });
    gearGridEl.appendChild(card);
  }
  const left = LOADOUT_SIZE - picked.size;
  packDoneBtn.disabled = left > 0;
  packDoneBtn.textContent = left > 0 ? `Välj ${left} ${left === 1 ? "sak" : "saker"} till` : "Gå in i skogen";
}
packDoneBtn.addEventListener("click", () => {
  if (picked.size !== LOADOUT_SIZE) return;
  loadout = GEAR.filter((g) => picked.has(g.id)).map((g) => g.id);
  loadout.forEach((id) => inventory.addItem(id));
  packOverlay.classList.add("hidden");
  saveGame();
});
if (!loadout) {
  renderPacking();
  packOverlay.classList.remove("hidden");
}

// ---------- actions (pick up, make fire, chop) ----------
// Recomputed every frame from what's around the player; the buttons are
// only rebuilt when the set of options actually changes.
const chopProgress = new Map();
let currentActions = [];
let actionsKey = "";

function nearestBurnableFire(pos, maxDist) {
  let best = null, bestD = maxDist;
  for (const c of campfires) {
    const d = Math.hypot(pos.x - c.fire.x, pos.z - c.fire.z);
    if (d <= bestD) { best = c; bestD = d; }
  }
  return best;
}

function nearestTree(pos) {
  let best = -1, bestD = CHOP_REACH;
  treeObstacles.forEach((ob, i) => {
    if (ob.disabled || i >= TREE_COUNT) return;
    const d = Math.hypot(pos.x - ob.x, pos.z - ob.z) - ob.radius;
    if (d <= bestD) { best = i; bestD = d; }
  });
  return best;
}

function collectActions(pos) {
  const list = [];
  if (inBag) {
    list.push({ key: "bagout", hotkey: "Q", label: "Kliv ur sovsäcken", run: leaveBag });
    const fireNear = nearestBurnableFire(pos, FIRE_REACH);
    if (fireNear && inventory.wood > 0 && isBurning(fireNear.fire) && fireNear.fire.fuel <= MAX_FUEL - FUEL_PER_WOOD) {
      list.push({ key: "feed", hotkey: "F", label: "Lägg på ved", run: () => feed(fireNear) });
    }
    return list;
  }
  // Sitting is always possible with C, but the button only shows where it
  // makes sense (under the tarp, by a fire) so it doesn't clutter the bar.
  if (sitting) list.push({ key: "standup", hotkey: "C", label: "Res dig", run: standUp });
  else if ((tarp && tarp.view.covers(pos.x, pos.z)) || nearestBurnableFire(pos, FIRE_REACH + 1)) {
    list.push({ key: "sitdown", hotkey: "C", label: "Sätt dig", run: sitDown });
  }
  const stick = nearestPickup(pos, sticks, takenSticks);
  if (stick) {
    list.push(inventory.armsFull
      ? { key: "armsfull", label: "Famnen är full", disabled: true }
      : { key: "stick", hotkey: "E", label: "Plocka upp pinne", run: () => pickStick(stick) });
  }
  const find = nearestPickup(pos, FINDABLES, takenFinds);
  if (find) {
    list.push(inventory.backpackFull
      ? { key: "bagfull", label: "Ryggsäcken är full", disabled: true }
      : { key: "find:" + find.id, hotkey: "E", label: `Ta ${find.name.toLowerCase()}`, run: () => pickFind(find) });
  }
  const fireNear = nearestBurnableFire(pos, FIRE_REACH);
  if (fireNear && inventory.wood > 0) {
    const full = fireNear.fire.fuel > MAX_FUEL - FUEL_PER_WOOD;
    list.push(full
      ? { key: "firefull", label: "Elden är full", disabled: true }
      : { key: "feed", hotkey: "F", label: isBurning(fireNear.fire) ? "Lägg på ved" : "Tänd igen", run: () => feed(fireNear) });
  } else if (!nearestBurnableFire(pos, FIRE_MIN_SPACING) && inventory.wood > 0) {
    const check = inventory.fireCheck();
    list.push(check.ok
      ? { key: "fire", hotkey: "F", label: "🔥 Gör eld", run: makeFire }
      : { key: "nofire:" + check.reason, label: `Gör eld — ${check.reason.toLowerCase()}`, disabled: true });
  }
  if (tarp && Math.hypot(pos.x - tarp.x, pos.z - tarp.z) < 2.2) {
    list.push(inventory.backpackFull
      ? { key: "tarpfull", label: "Ingen plats för tarpen i ryggsäcken", disabled: true }
      : { key: "tarpdown", hotkey: "T", label: "Ta ner tarpen", run: takeDownTarp });
  } else if (!tarp && inventory.has("tarp")) {
    const crowded = treeObstacles.some((ob, i) => i < TREE_COUNT && !ob.disabled && Math.hypot(pos.x - ob.x, pos.z - ob.z) < 1.1);
    list.push(crowded
      ? { key: "tarpcrowded", label: "⛺ För tätt mellan träden för tarpen", disabled: true }
      : { key: "tarpup", hotkey: "T", label: "⛺ Spänn upp tarpen", run: pitchTarp });
  }
  // Only offered once it matters (evening, or you're no longer warm) so it
  // doesn't sit in the action bar all day.
  if (inventory.has("sovsack") && (atmosphere.duskT > 0.3 || body.warmth < 0.95)) {
    list.push({ key: "bagin", hotkey: "Q", label: "🛌 Krypa ner i sovsäcken", run: enterBag });
  }
  if (inventory.has("yxa")) {
    const tree = nearestTree(pos);
    if (tree >= 0) {
      const done = chopProgress.get(tree) ?? 0;
      list.push({ key: "chop:" + tree + ":" + done, hotkey: "R", label: done ? `🪓 Hugg (${done}/${CHOPS_TO_FELL})` : "🪓 Hugg ner trädet", run: () => chop(tree) });
    }
  }
  return list;
}

function renderActions(list) {
  const key = list.map((a) => a.key).join("|");
  if (key === actionsKey) return;
  actionsKey = key;
  actionsEl.innerHTML = "";
  for (const a of list) {
    const btn = document.createElement("button");
    btn.textContent = a.label;
    if (a.disabled) btn.disabled = true;
    else {
      if (a.hotkey) {
        const kbd = document.createElement("kbd");
        kbd.textContent = a.hotkey;
        btn.appendChild(kbd);
      }
      btn.addEventListener("click", () => { ambience.start(); a.run(); });
    }
    actionsEl.appendChild(btn);
  }
}

function pickStick(stick) {
  if (takenSticks.has(stick.id) || !inventory.addWood(1)) return;
  takenSticks.add(stick.id);
  stickVisuals.hide(stick.id);
  ambience.playPickup();
  showInfo(`🪵 Pinne — ${inventory.wood}/${ARMS_CAPACITY} i famnen`);
  saveGame();
}

function pickFind(find) {
  if (takenFinds.has(find.id) || !inventory.addItem(find.id)) return;
  takenFinds.add(find.id);
  findableVisuals.hide(find.id);
  ambience.playPickup();
  showInfo(`${find.emoji} ${find.name} — i ryggsäcken`);
  saveGame();
}

function makeFire() {
  if (!inventory.fireCheck().ok) return;
  // Built a little in front of you, wherever you're facing.
  camera.getWorldDirection(lookDir);
  const flat = Math.hypot(lookDir.x, lookDir.z) || 1;
  const pos = playerCam.position;
  const x = pos.x + (lookDir.x / flat) * 1.8, z = pos.z + (lookDir.z / flat) * 1.8;
  inventory.takeWood(WOOD_PER_FIRE);
  addCampfire(lightFire(x, z, WOOD_PER_FIRE));
  ambience.playStrike();
  showInfo("🔥 Gnistorna tar fyr i veden");
  saveGame();
}

function feed(view) {
  const wasOut = !isBurning(view.fire);
  if (wasOut && !inventory.has("tandstal")) { showInfo("Du har inget att tända med"); return; }
  const used = feedFire(view.fire, inventory.wood);
  if (used > 0) inventory.takeWood(used);
  if (wasOut) ambience.playStrike(); else ambience.playPickup();
  showInfo(wasOut ? "🔥 Elden lever igen" : `Elden får ${used} ${used === 1 ? "bit" : "bitar"} ved`);
  saveGame();
}

function pitchTarp() {
  const pos = playerCam.position;
  camera.getWorldDirection(lookDir);
  // You end up standing under the middle of it, the high side behind you.
  const rot = Math.atan2(-lookDir.x, -lookDir.z) + Math.PI;
  inventory.removeItem("tarp");
  pitchTarpAt(pos.x, pos.z, rot);
  ambience.playRustle();
  showInfo("⛺ Tarpen är uppe — sätt dig för att få plats under den");
  saveGame();
}

function takeDownTarp() {
  if (!tarp || !inventory.addItem("tarp")) return;
  tarp.view.remove();
  tarp = null;
  ambience.playRustle();
  showInfo("⛺ Tarpen är nedpackad");
  saveGame();
}

function sitDown() {
  sitting = true;
  const p = playerCam.position;
  if (tarp && tarp.view.covers(p.x, p.z)) showInfo("⛺ Du kryper in under tarpen");
}

function standUp() {
  sitting = false;
}

function enterBag() {
  inBag = true;
  sitting = false;
  ambience.playRustle();
  showInfo(tarp && tarp.view.covers(playerCam.position.x, playerCam.position.z)
    ? "🛌 Varmt och torrt under tarpen"
    : weather.raining ? "🛌 Regnet blöter ner sovsäcken…" : "🛌 Du kryper ner i sovsäcken");
}

function leaveBag() {
  inBag = false;
  ambience.playRustle();
}

function chop(tree) {
  const done = (chopProgress.get(tree) ?? 0) + 1;
  ambience.playChop();
  if (done < CHOPS_TO_FELL) { chopProgress.set(tree, done); return; }
  chopProgress.delete(tree);
  fellTree(tree);
  felledTrees.add(tree);
  ambience.playTreeFall();
  const got = inventory.addWood(WOOD_PER_TREE);
  showInfo(got > 0 ? `Trädet faller — ${got} vedträn i famnen` : "Trädet faller — men famnen är redan full");
  saveGame();
}

window.addEventListener("keydown", (e) => {
  if (!packOverlay.classList.contains("hidden") || e.repeat) return;
  const hk = { KeyE: "E", KeyF: "F", KeyR: "R", KeyT: "T", KeyQ: "Q", KeyC: "C" }[e.code];
  if (!hk) return;
  const a = currentActions.find((x) => x.hotkey === hk && !x.disabled);
  if (a) a.run();
  else if (hk === "C" && !inBag) sitDown();
});

endingContinueBtn.addEventListener("click", () => endingOverlay.classList.add("hidden"));
endingRestartBtn.addEventListener("click", () => {
  clearSave();
  location.reload();
});

// ---------- resize ----------
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

// ---------- render loop ----------
const clock = new THREE.Clock();
const lookDir = new THREE.Vector3();
let fpsAccum = 0, fpsFrames = 0, fpsTimer = 0;
let saveTimer = 0;

// Warmth/wetness meters, the frost vignette, and a one-line status. The
// cold warnings only fire on the way down (with a margin before they can
// fire again) so they don't flicker at the threshold.
let coldWarned = false, freezeWarned = false;
function updateBodyHud(fireHeat, sheltered, underTarp) {
  warmthFillEl.style.width = `${Math.round(body.warmth * 100)}%`;
  warmthFillEl.classList.toggle("cold", body.warmth < COLD_THRESHOLD);
  wetFillEl.style.width = `${Math.round(body.wetness * 100)}%`;
  frostEl.style.opacity = coldEffect(body).toFixed(2);

  if (!coldWarned && body.warmth < COLD_THRESHOLD) { coldWarned = true; showInfo("🥶 Du börjar frysa — en eld eller sovsäcken skulle hjälpa"); }
  if (coldWarned && body.warmth > COLD_THRESHOLD + 0.15) coldWarned = false;
  if (!freezeWarned && body.warmth < FREEZING_THRESHOLD) { freezeWarned = true; showInfo("🥶 Du skakar av köld och orkar knappt gå"); }
  if (freezeWarned && body.warmth > FREEZING_THRESHOLD + 0.15) freezeWarned = false;

  let status = "";
  if (inBag) status = "🛌 I sovsäcken";
  else if (fireHeat > 0.05) status = "🔥 Värms av elden";
  else if (sheltered) status = weather.intensity > 0.1 ? "⛺ Torrt under tarpen" : "⛺ Under tarpen";
  else if (underTarp && weather.intensity > 0.1) status = "⛺ Sätt dig för att få plats under tarpen";
  else if (sitting) status = "Sitter";
  else if (weather.intensity > 0.3) status = body.wetness > 0.8 ? "💧 Genomblöt" : "🌧️ Regn";
  if (statusChipEl.textContent !== status) statusChipEl.textContent = status;
}

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  const paused = !packOverlay.classList.contains("hidden");
  let input = paused ? { forward: 0, strafe: 0 } : controls.getMoveInput();
  // Walking off gets you out of the bag / up on your feet.
  if (inBag && (input.forward || input.strafe)) leaveBag();
  if (sitting && (input.forward || input.strafe)) standUp();
  if (inBag || sitting) input = { forward: 0, strafe: 0 };
  const speed = walkSpeedFactor(body);
  input = { forward: input.forward * speed, strafe: input.strafe * speed };
  if (!hintHidden && (input.forward || input.strafe)) {
    hintHidden = true;
    hint.classList.add("hidden");
  }

  eyeOffset += ((inBag ? BAG_EYE_OFFSET : sitting ? SIT_EYE_OFFSET : 0) - eyeOffset) * Math.min(1, dt * 4);
  playerCam.update(dt, input, treeObstacles, PLAY_BOUNDS, { eyeOffset, shiver: coldEffect(body) });
  const pos = playerCam.position;

  atmosphere.playerLight.position.set(camera.position.x, camera.position.y + 0.2, camera.position.z);
  camera.getWorldDirection(lookDir);
  atmosphere.playerLightTarget.position.set(
    camera.position.x + lookDir.x * 5,
    camera.position.y + lookDir.y * 5,
    camera.position.z + lookDir.z * 5
  );

  const exitDist = distanceToExit(pos);
  const closeness = 1 - THREE.MathUtils.clamp(exitDist / EXIT_GLOW_START_DIST, 0, 1);
  atmosphere.setExitCloseness(closeness);
  if (!paused) {
    const event = weather.update(dt);
    if (event === "start") showInfo("🌧️ Det börjar regna");
    if (event === "stop") showInfo("Regnet avtar");
  }
  atmosphere.setRain(weather.intensity);
  atmosphere.update(paused ? 0 : dt); // time stands still on the packing screen
  // The tarp is pitched low — you only fit under it sitting or lying down.
  const underTarp = !!tarp && tarp.view.covers(pos.x, pos.z);
  const sheltered = underTarp && (sitting || inBag);
  rain.update(dt, weather.intensity, pos, terrainHeight(pos.x, pos.z));
  ambience.setRain(weather.intensity, sheltered);

  updateWind(elapsed);
  fireflies.update(elapsed, atmosphere.duskT);
  landmarkVisuals.update(dt, elapsed);
  findableVisuals.update(dt);

  let fireCloseness = 0, fireHeat = 0;
  for (const c of campfires) {
    const fireCovered = !!tarp && tarp.view.covers(c.fire.x, c.fire.z);
    if (!paused) burnFire(c.fire, dt * (fireCovered ? 1 : 1 + (RAIN_FIRE_BURN - 1) * weather.intensity));
    c.update(elapsed, atmosphere.duskT);
    if (isBurning(c.fire)) {
      const d = Math.hypot(pos.x - c.fire.x, pos.z - c.fire.z);
      fireCloseness = Math.max(fireCloseness, 1 - THREE.MathUtils.clamp(d / 12, 0, 1));
      fireHeat = Math.max(fireHeat, fireStrength(c.fire) * (1 - THREE.MathUtils.clamp(d / FIRE_WARM_RADIUS, 0, 1)));
    }
  }
  ambience.setFireCloseness(fireCloseness);

  if (!paused && loadout) {
    updateBody(body, dt, { rain: weather.intensity, sheltered, fireHeat, inBag, duskT: atmosphere.duskT });
    updateBodyHud(fireHeat, sheltered, underTarp);
  }

  currentActions = paused ? [] : collectActions(pos);
  renderActions(currentActions);
  actionsEl.classList.toggle("above-hint", !hintHidden);
  ambience.onDistanceWalked(playerCam.distanceWalked);

  const newlyFound = checkDiscoveries(pos, journal.discovered);
  for (const id of newlyFound) {
    journal.add(id);
    landmarkVisuals.hide(id);
    const lm = LANDMARKS.find((l) => l.id === id);
    showDiscoveryToast(lm.text);
    saveGame();
  }

  if (!endingShown && hasReachedExit(pos)) {
    endingShown = true;
    endingOverlay.classList.remove("hidden");
    saveGame();
  }

  renderer.render(scene, camera);

  saveTimer += dt;
  if (saveTimer > AUTOSAVE_INTERVAL) { saveTimer = 0; saveGame(); }

  fpsAccum += dt; fpsFrames++; fpsTimer += dt;
  if (fpsTimer > 0.5) {
    fpsEl.textContent = Math.round(fpsFrames / fpsAccum) + " fps";
    fpsAccum = 0; fpsFrames = 0; fpsTimer = 0;
  }

  requestAnimationFrame(tick);
}
updateFragmentCount();
tick();
