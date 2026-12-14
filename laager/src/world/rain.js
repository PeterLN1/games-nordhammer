import * as THREE from "three";

// Rain as short line streaks in a box that follows the player — the
// drops wrap around inside it, so a few thousand lines cover the whole
// visible area wherever you walk. Opacity follows the weather intensity.
const COUNT = 2200;
const HALF = 13;      // box half-width around the player
const HEIGHT = 11;
const FALL_SPEED = 13;
const STREAK = 0.38;

export function buildRain(scene) {
  const positions = new Float32Array(COUNT * 6);
  const offsets = new Float32Array(COUNT * 3); // x, y, z within the box
  for (let i = 0; i < COUNT; i++) {
    offsets[i * 3] = (Math.random() * 2 - 1) * HALF;
    offsets[i * 3 + 1] = Math.random() * HEIGHT;
    offsets[i * 3 + 2] = (Math.random() * 2 - 1) * HALF;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xaab4bc, transparent: true, opacity: 0, depthWrite: false });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  scene.add(lines);

  return {
    update(dt, intensity, center, groundY) {
      lines.visible = intensity > 0.01;
      if (!lines.visible) return;
      mat.opacity = 0.45 * intensity;
      const baseY = groundY - 1;
      for (let i = 0; i < COUNT; i++) {
        let y = offsets[i * 3 + 1] - FALL_SPEED * dt;
        if (y < 0) y += HEIGHT;
        offsets[i * 3 + 1] = y;
        const x = center.x + offsets[i * 3], z = center.z + offsets[i * 3 + 2];
        const j = i * 6;
        positions[j] = x + 0.05; positions[j + 1] = baseY + y + STREAK; positions[j + 2] = z;
        positions[j + 3] = x; positions[j + 4] = baseY + y; positions[j + 5] = z;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
