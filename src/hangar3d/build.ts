// The 3D hangar shows the same realistic aircraft as the flight view (src/game/world3d/craft.ts): a lofted fuselage
// with panel lines, airfoil wings with hinged flaps and ailerons, a glazed cockpit with the pilot, twisted propeller
// blades and oleo landing gear. No model files are downloaded; the only cost is the three.js code (loaded on demand).
// Nose points along +x, up is +y and the wing span runs along z. Every mesh carries userData.part so a tap can be
// mapped to an educational component.
import * as THREE from 'three';
import type { GameAircraft } from '../types';
import type { PartId } from './parts';
import { buildCraft, disposeCraft } from '../game/world3d/craft';

export interface BuiltAircraft {
  group: THREE.Group;
  parts: Map<PartId, THREE.Mesh[]>;
  /** Propellers: spun by the viewer unless the user prefers reduced motion. */
  spinners: THREE.Object3D[];
  /** Radius of a sphere that holds the whole aircraft, used to frame the camera. */
  radius: number;
  /** y coordinate of the ground under the wheels. */
  groundY: number;
}

export function buildAircraft(ac: GameAircraft, accent: string): BuiltAircraft {
  const craft = buildCraft(ac, accent);
  const group = new THREE.Group();
  group.add(craft.group);
  // Flaps out a little, so the hinged surfaces can be seen; lights off in the bright hangar.
  craft.pose?.(0.35, 0, 0);
  for (const l of craft.lights) { l.mesh.userData.part = l.kind === 'white' || l.kind === 'beacon' ? 'fuselage' : 'wing'; l.mesh.visible = l.kind === 'red' || l.kind === 'green'; }
  for (const p of craft.props) p.disc.userData.part = 'engine';
  // Each part gets its own copy of its materials, so highlighting one part does not light up another that shares them.
  const parts = new Map<PartId, THREE.Mesh[]>();
  const copies = new Map<string, THREE.Material>();
  craft.group.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const id = m.userData.part as PartId | undefined; if (!id) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.InstancedMesh).isInstancedMesh) return;
    const key = `${id}:${mat.uuid}`;
    let c = copies.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!c) { c = mat.clone(); copies.set(key, c); }
    m.material = c;
    const list = parts.get(id) ?? []; list.push(m); parts.set(id, list);
  });
  const box = new THREE.Box3().setFromObject(group);
  const centre = (box.min.y + box.max.y) / 2;
  group.position.y = -centre;
  const half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
  return { group, parts, spinners: craft.props.map((p) => p.blades), radius: half * 1.08, groundY: box.min.y - centre, ...{ craft } };
}

/** Releases GPU resources held by a built aircraft. */
export function disposeAircraft(a: BuiltAircraft) {
  const craft = (a as BuiltAircraft & { craft?: ReturnType<typeof buildCraft> }).craft;
  a.group.traverse((o) => {
    const m = o as THREE.Mesh;
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
  });
  if (craft) disposeCraft(craft);
}
