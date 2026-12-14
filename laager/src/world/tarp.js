import * as THREE from "three";
import { terrainHeight } from "./terrain.js";

// A pitched tarp: a sloping sheet on four sticks. Standing (or lying in
// a sleeping bag) within SHELTER_RADIUS of its center keeps the rain off,
// and a fire under it doesn't get rained on either.
export const SHELTER_RADIUS = 1.5;

export function buildTarp(scene, { x, z, rot }) {
  const group = new THREE.Group();
  group.position.set(x, terrainHeight(x, z), z);
  group.rotation.y = rot;

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x5a432c, flatShading: true, roughness: 1 });
  const corners = [[-1.2, -1.1, 1.75], [1.2, -1.1, 1.75], [-1.2, 1.1, 1.05], [1.2, 1.1, 1.05]];
  for (const [px, pz, h] of corners) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, h, 5), poleMat);
    pole.position.set(px, h / 2, pz);
    group.add(pole);
  }
  // The sheet: a thin box tilted between the high and low pole pairs.
  const rise = 1.75 - 1.05, run = 2.2;
  const sheet = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.02, Math.hypot(rise, run) + 0.2),
    new THREE.MeshStandardMaterial({ color: 0x66784a, emissive: 0x1c2412, flatShading: true, roughness: 0.9, side: THREE.DoubleSide })
  );
  sheet.position.set(0, (1.75 + 1.05) / 2 + 0.02, 0);
  sheet.rotation.x = Math.atan2(rise, run);
  group.add(sheet);
  scene.add(group);

  return {
    covers(px, pz) { return Math.hypot(px - x, pz - z) <= SHELTER_RADIUS; },
    remove() { scene.remove(group); },
  };
}
