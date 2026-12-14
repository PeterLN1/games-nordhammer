import * as THREE from "three";
import { terrainHeight } from "./terrain.js";
import { fireStrength } from "../core/fire.js";

// One campfire: a ring of stones, crossed logs, a few flickering flame
// cones and a warm point light. The fuel itself lives in the plain fire
// record (core/fire.js); this only draws it.
const STONE_GEO = new THREE.DodecahedronGeometry(0.11, 0);
const LOG_GEO = new THREE.CylinderGeometry(0.05, 0.06, 0.62, 6);
const FLAME_GEO = new THREE.ConeGeometry(0.16, 0.6, 6, 1, true);
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6a6a66, flatShading: true, roughness: 1 });
const logMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, flatShading: true, roughness: 1 });
const charMat = new THREE.MeshStandardMaterial({ color: 0x1a1612, flatShading: true, roughness: 1 });
const flameMats = [0xffb347, 0xff7a2a, 0xffe08a].map((c) => new THREE.MeshBasicMaterial({
  color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
}));

// Candela units (see the note in atmosphere.js). In daylight a fire
// barely lights anything around it, so the light is scaled by how dark it
// is (`darkness`, 0 = midday, 1 = night) instead of one fixed value that
// would either vanish at night or paint the forest orange at noon.
const LIGHT_DAY = 12;
const LIGHT_NIGHT = 110;

export function buildCampfire(scene, fire) {
  const group = new THREE.Group();
  group.position.set(fire.x, terrainHeight(fire.x, fire.z), fire.z);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stone = new THREE.Mesh(STONE_GEO, stoneMat);
    stone.position.set(Math.cos(a) * 0.42, 0.05, Math.sin(a) * 0.42);
    stone.rotation.set(a, a * 2, 0);
    group.add(stone);
  }
  const logs = [];
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(LOG_GEO, logMat);
    log.rotation.set(0, (i / 3) * Math.PI, Math.PI / 2 - 0.35);
    log.position.y = 0.12;
    log.rotation.order = "YZX";
    group.add(log);
    logs.push(log);
  }
  const flames = flameMats.map((mat, i) => {
    const f = new THREE.Mesh(FLAME_GEO, mat);
    f.position.set((i - 1) * 0.07, 0.32, (i % 2) * 0.05);
    group.add(f);
    return f;
  });
  const light = new THREE.PointLight(0xff9a4a, 0, 16, 2);
  light.position.y = 0.6;
  group.add(light);
  scene.add(group);

  let seed = Math.random() * 100;
  return {
    fire,
    update(elapsed, darkness = 0) {
      const strength = fireStrength(fire);
      const burning = strength > 0;
      flames.forEach((f, i) => {
        f.visible = burning;
        if (!burning) return;
        const flick = 0.8 + Math.sin(elapsed * (9 + i * 3) + seed + i) * 0.12 + Math.sin(elapsed * 23 + i * 5) * 0.08;
        f.scale.set(strength * (0.9 + i * 0.1), strength * flick * (1.1 - i * 0.15), strength * (0.9 + i * 0.1));
        f.position.y = 0.3 * strength * flick;
        f.rotation.y = elapsed * (0.5 + i * 0.3);
      });
      light.intensity = burning ? THREE.MathUtils.lerp(LIGHT_DAY, LIGHT_NIGHT, darkness) * strength * (0.85 + Math.sin(elapsed * 13 + seed) * 0.08 + Math.sin(elapsed * 31) * 0.05) : 0;
      for (const log of logs) log.material = burning ? logMat : charMat;
    },
  };
}
