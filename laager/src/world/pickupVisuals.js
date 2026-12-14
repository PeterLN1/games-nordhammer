import * as THREE from "three";
import { terrainHeight } from "./terrain.js";

// Sticks: one InstancedMesh for all of them, lying flat with a slight
// random tilt. A picked-up stick is collapsed to zero scale.
export function buildStickVisuals(scene, sticks, taken) {
  const geo = new THREE.CylinderGeometry(0.028, 0.04, 1, 5);
  geo.rotateZ(Math.PI / 2); // lie along x
  const mat = new THREE.MeshStandardMaterial({ color: 0x7a5c3c, flatShading: true, roughness: 1 });
  const mesh = new THREE.InstancedMesh(geo, mat, sticks.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  sticks.forEach((st, i) => {
    if (taken.has(st.id)) { mesh.setMatrixAt(i, zero); return; }
    e.set(0, st.rot, (st.rot % 0.2) - 0.1);
    q.setFromEuler(e);
    p.set(st.x, terrainHeight(st.x, st.z) + 0.04, st.z);
    s.set(st.length, 1, 1);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  });
  scene.add(mesh);

  return {
    hide(id) {
      mesh.setMatrixAt(id, zero);
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// Found objects: a small, faintly lit low-poly lump each, so they catch
// the eye in the fog without reading as glowing waypoints like the
// landmark markers do.
export function buildFindableVisuals(scene, findables, taken) {
  const geo = new THREE.IcosahedronGeometry(0.13, 0);
  const meshes = new Map();
  for (const f of findables) {
    const mat = new THREE.MeshStandardMaterial({ color: f.color, emissive: f.color, emissiveIntensity: 0.25, flatShading: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(f.x, terrainHeight(f.x, f.z) + 0.12, f.z);
    mesh.visible = !taken.has(f.id);
    scene.add(mesh);
    meshes.set(f.id, mesh);
  }
  return {
    hide(id) {
      const mesh = meshes.get(id);
      if (mesh) mesh.visible = false;
    },
    update(dt) {
      for (const mesh of meshes.values()) if (mesh.visible) mesh.rotation.y += dt * 0.4;
    },
  };
}

// The armful of wood, drawn in the lower part of the view so you can see
// what you're carrying. Children of the camera, so it follows every move.
export function buildArmsView(camera, capacity) {
  const group = new THREE.Group();
  group.position.set(0.1, -0.33, -0.62);
  group.rotation.set(0.3, 0.75, 0.2);
  camera.add(group);
  const geo = new THREE.CylinderGeometry(0.011, 0.016, 0.4, 5);
  geo.rotateZ(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a6a46, flatShading: true, roughness: 1, emissive: 0x4a3420, emissiveIntensity: 0.8 });
  const pieces = [];
  for (let i = 0; i < capacity; i++) {
    const piece = new THREE.Mesh(geo, mat);
    const row = Math.floor(i / 3), col = i % 3;
    piece.position.set((col - 1) * 0.03 + row * 0.012, row * 0.034, (col - 1) * 0.045);
    piece.rotation.set(((i * 53) % 7 - 3) * 0.05, ((i * 37) % 11 - 5) * 0.07, ((i * 29) % 5 - 2) * 0.06);
    piece.visible = false;
    group.add(piece);
    pieces.push(piece);
  }
  return {
    setCount(n) { pieces.forEach((p, i) => { p.visible = i < n; }); },
  };
}
