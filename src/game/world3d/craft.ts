// Realistic aircraft for the 3D flight view, built from code like the aircraft in AFTERFALL: a lofted fuselage
// (cross-sections joined along a smooth profile), wings and tail surfaces with a real NACA four-digit airfoil section,
// lathe-turned nacelles and spinners, and physically based paint, glass and metal. Nose along +x, up +y, span along z.
// Units are metres; the scene scales the model to the size the 2D game draws.
import * as THREE from 'three';
import type { GameAircraft } from '../../types';

export interface Craft {
  group: THREE.Group;
  /** Length of the model in metres (nose to tail). */
  length: number;
  gear: THREE.Object3D[];
  props: { blades: THREE.Object3D; disc: THREE.Mesh }[];
  /** Navigation and strobe lights, shown in low light. */
  lights: { mesh: THREE.Mesh; kind: 'red' | 'green' | 'white' | 'strobe' | 'beacon' }[];
  materials: THREE.Material[];
}

interface Spec {
  L: number; R: number; hw: number;
  wing: { half: number; root: number; tip: number; sweep: number; t: number; dihedral: number; x: number; y: number };
  hs: { half: number; root: number; tip: number; sweep: number; t: number; x: number; y: number };
  fin: { h: number; root: number; tip: number; sweep: number; x: number };
  gearLen: number; tTail: boolean; retract: boolean;
}

const SPEC: Record<GameAircraft['kind'], (high: boolean) => Spec> = {
  single: (high) => ({ L: 8.3, R: 0.6, hw: 0.56, wing: { half: 5.5, root: 1.62, tip: 1.12, sweep: 0.12, t: 0.13, dihedral: high ? 0.03 : 0.08, x: 0.55, y: high ? 0.72 : -0.42 }, hs: { half: 1.75, root: 1.15, tip: 0.72, sweep: 0.25, t: 0.1, x: -3.6, y: 0.08 }, fin: { h: 1.55, root: 1.55, tip: 0.75, sweep: 0.85, x: -3.45 }, gearLen: 0.95, tTail: false, retract: false }),
  twin: () => ({ L: 8.9, R: 0.66, hw: 0.6, wing: { half: 5.9, root: 1.85, tip: 1.15, sweep: 0.14, t: 0.14, dihedral: 0.1, x: 0.35, y: -0.42 }, hs: { half: 2.05, root: 1.15, tip: 0.78, sweep: 0.25, t: 0.1, x: -3.65, y: 1.55 }, fin: { h: 1.7, root: 1.75, tip: 0.85, sweep: 0.95, x: -3.5 }, gearLen: 1.0, tTail: true, retract: true }),
  turboprop: () => ({ L: 22.7, R: 1.38, hw: 1.33, wing: { half: 13.5, root: 3.0, tip: 1.6, sweep: 0.55, t: 0.15, dihedral: 0.035, x: 0.9, y: 1.25 }, hs: { half: 5.3, root: 2.3, tip: 1.3, sweep: 1.1, t: 0.11, x: -10.4, y: 1.0 }, fin: { h: 4.3, root: 4.1, tip: 2.1, sweep: 2.6, x: -9.6 }, gearLen: 1.55, tTail: false, retract: true }),
  jet: () => ({ L: 14.4, R: 0.86, hw: 0.82, wing: { half: 7.0, root: 2.9, tip: 1.0, sweep: 1.9, t: 0.12, dihedral: 0.06, x: -0.3, y: -0.55 }, hs: { half: 2.8, root: 1.8, tip: 0.8, sweep: 1.25, t: 0.1, x: -6.2, y: 3.0 }, fin: { h: 2.6, root: 2.7, tip: 1.6, sweep: 1.7, x: -5.9 }, gearLen: 1.05, tTail: true, retract: true }),
  airliner: () => ({ L: 39.5, R: 1.98, hw: 1.98, wing: { half: 17.2, root: 7.0, tip: 1.6, sweep: 6.6, t: 0.11, dihedral: 0.1, x: 1.2, y: -1.25 }, hs: { half: 7.2, root: 4.4, tip: 1.6, sweep: 3.6, t: 0.09, x: -16.8, y: 0.7 }, fin: { h: 6.6, root: 6.8, tip: 2.6, sweep: 5.0, x: -15.2 }, gearLen: 2.2, tTail: false, retract: true }),
};

/** NACA 00xx half thickness at chord fraction x, for thickness ratio t. */
const naca = (x: number, t: number) => 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);

/**
 * A lifting surface (wing, tailplane or fin) with an airfoil section. Chord along x, span along +z from z = 0.
 * `vertical` turns the span to +y for a fin.
 */
function foil(opt: { half: number; root: number; tip: number; sweep: number; t: number; dihedral?: number; twist?: number; vertical?: boolean; tipCap?: boolean }): THREE.BufferGeometry {
  const C = 18; const S = 8;
  const xs: number[] = [];
  for (let i = 0; i <= C; i++) { const a = (i / C) * Math.PI; xs.push((1 - Math.cos(a)) / 2); }
  const pos: number[] = []; const idx: number[] = [];
  const ring = 2 * C; // upper surface te -> le, lower surface le -> te
  for (let j = 0; j <= S; j++) {
    const s = j / S;
    const chord = opt.root + (opt.tip - opt.root) * s;
    const le = opt.root / 2 - opt.sweep * s;
    const span = opt.half * s;
    const lift = span * Math.tan(opt.dihedral ?? 0);
    const tk = opt.t * (1 - 0.25 * s);
    for (let k = 0; k < ring; k++) {
      const upper = k < C;
      const xi = upper ? xs[C - k] : xs[k - C];
      const th = naca(Math.max(1e-4, xi), tk) * chord * (upper ? 1 : -1);
      const x = le - xi * chord;
      if (opt.vertical) pos.push(x, span, th); else pos.push(x, th + lift, span);
    }
  }
  for (let j = 0; j < S; j++) for (let k = 0; k < ring; k++) {
    const a = j * ring + k; const b = j * ring + ((k + 1) % ring); const c = a + ring; const d = b + ring;
    idx.push(a, c, b, b, c, d);
  }
  // Close the tip with a fan.
  const base = S * ring; const tipC = pos.length / 3;
  const tl = opt.root / 2 - opt.sweep - opt.tip / 2; const ts = opt.half; const tlift = opt.half * Math.tan(opt.dihedral ?? 0);
  if (opt.vertical) pos.push(tl, ts, 0); else pos.push(tl, tlift, ts);
  for (let k = 0; k < ring; k++) idx.push(base + k, tipC, base + ((k + 1) % ring));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (opt.vertical) { /* fin faces: winding is mirrored by the swap of y and z */ const a = g.index!.array as unknown as number[]; for (let i = 0; i < a.length; i += 3) { const tmp = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = tmp; } }
  g.computeVertexNormals();
  return g;
}

/** A body of revolution around x from a profile of [x, radius] points (front first), for nacelles and spinners. */
function lathe(profile: [number, number][], seg = 28): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(profile.map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-3), x)), seg);
  g.rotateZ(-Math.PI / 2);
  return g;
}

function mirrorZ(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const m = g.clone(); m.scale(1, 1, -1);
  const a = m.index!.array as unknown as number[];
  for (let i = 0; i < a.length; i += 3) { const tmp = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = tmp; }
  m.computeVertexNormals();
  return m;
}

/**
 * The fuselage: superelliptic cross-sections along x, with the radius, the centre height and the flattening varying
 * along the length. Vertex colours carry the livery: a cheat line along the side and the paint scheme.
 */
function fuselage(s: Spec, kind: GameAircraft['kind'], accent: THREE.Color): THREE.BufferGeometry {
  const M = 64; const N = 32; const { L, R } = s;
  const nose = kind === 'airliner' ? 0.13 : kind === 'jet' ? 0.2 : kind === 'turboprop' ? 0.1 : 0.16;
  const tailStart = kind === 'airliner' ? 0.62 : kind === 'jet' ? 0.6 : 0.5;
  const pos: number[] = []; const col: number[] = []; const idx: number[] = [];
  const white = new THREE.Color(kind === 'airliner' ? '#f4f6f9' : '#f6f7f9');
  const belly = new THREE.Color(kind === 'airliner' ? '#c9ced6' : '#e9ecf0');
  const dark = new THREE.Color('#1b2430');
  for (let i = 0; i <= M; i++) {
    const f = i / M; // 0 nose, 1 tail
    const x = L / 2 - f * L;
    let r: number; let cy = 0; let squash = 1;
    if (f < nose) { const q = f / nose; r = R * Math.sqrt(1 - (1 - q) * (1 - q)) * (kind === 'single' || kind === 'twin' ? 0.55 + 0.45 * q : 1); if (kind !== 'airliner') cy = -R * 0.18 * (1 - q); }
    else if (f < tailStart) r = R;
    else { const q = (f - tailStart) / (1 - tailStart); r = R * (1 - 0.86 * Math.pow(q, 1.25)); cy = R * 0.62 * Math.pow(q, 1.6); squash = 1 - 0.25 * q; }
    if (kind === 'single' || kind === 'twin') { if (f < nose + 0.04) r = Math.max(r, R * 0.55); }
    const rw = r * s.hw / R; const rh = r * squash;
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2; const c = Math.cos(a); const sn = Math.sin(a);
      // Superellipse: slightly boxy cabins for the light aircraft.
      const e = kind === 'single' || kind === 'twin' ? 2.6 : 2.1;
      const yy = Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * rh; const zz = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / e) * rw;
      pos.push(x, cy + yy, zz);
      // Paint: white top, light belly, a cheat line in the livery colour, a dark anti-glare panel before the windscreen.
      const h = c; // 1 top, -1 bottom
      let paint = h < -0.35 ? belly : white;
      if (h > -0.12 && h < 0.08 && f > nose * 0.6 && f < 0.97) paint = accent;
      if (h > -0.2 && h < -0.13 && f > nose && f < 0.9) paint = accent;
      if (kind !== 'airliner' && h > 0.55 && f > nose * 0.55 && f < nose + 0.05) paint = dark;
      col.push(paint.r, paint.g, paint.b);
    }
  }
  for (let i = 0; i < M; i++) for (let k = 0; k < N; k++) {
    const a = i * (N + 1) + k; const b = a + 1; const c = a + N + 1; const d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildCraft(ac: GameAircraft, liveryHex: string): Craft {
  const kind = ac.kind; const s = SPEC[kind](!!ac.highWing);
  const accent = new THREE.Color(liveryHex);
  const group = new THREE.Group();
  const materials: THREE.Material[] = [];
  const mat = <T extends THREE.Material>(m: T) => { materials.push(m); return m; };
  const paint = mat(new THREE.MeshPhysicalMaterial({ color: '#f5f6f8', roughness: 0.34, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12 }));
  const livery = mat(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12 }));
  const accentM = mat(new THREE.MeshPhysicalMaterial({ color: accent, roughness: 0.34, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12 }));
  const glass = mat(new THREE.MeshPhysicalMaterial({ color: '#0b1724', roughness: 0.04, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.6 }));
  const metal = mat(new THREE.MeshStandardMaterial({ color: '#a9b2bd', roughness: 0.32, metalness: 0.85 }));
  const darkMetal = mat(new THREE.MeshStandardMaterial({ color: '#2a3038', roughness: 0.45, metalness: 0.6 }));
  const black = mat(new THREE.MeshStandardMaterial({ color: '#16191d', roughness: 0.6, metalness: 0.1 }));
  const tyre = mat(new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.9, metalness: 0 }));
  // Thin parts (wings, fins, struts) are built from hand-made faces, so paint and metal draw both sides.
  for (const m of [paint, livery, accentM, metal, darkMetal, black]) m.side = THREE.DoubleSide;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = group) => { const o = new THREE.Mesh(g, m); o.castShadow = true; parent.add(o); return o; };

  // Fuselage and glazing.
  mesh(fuselage(s, kind, accent), livery);
  const { L, R } = s;
  if (kind === 'airliner') {
    // Flight-deck windows and a row of cabin windows.
    const wg = new THREE.BoxGeometry(0.34, 0.42, 0.05);
    const win = new THREE.InstancedMesh(wg, glass, 2 * 30); let n = 0;
    const m4 = new THREE.Matrix4();
    for (const side of [1, -1]) for (let i = 0; i < 30; i++) { m4.makeTranslation(L * 0.3 - i * 0.95, R * 0.42, side * (R * 0.985)); win.setMatrixAt(n++, m4); }
    group.add(win);
    const deck = mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.6), glass);
    deck.scale.set(R * 1.15, R * 0.5, R * 0.86); deck.position.set(L / 2 - R * 1.55, R * 0.12, 0); deck.rotation.z = -0.55;
  } else {
    const cab = mesh(new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    const cx = kind === 'jet' ? L * 0.27 : kind === 'turboprop' ? L * 0.4 : L * 0.17;
    cab.scale.set(R * (kind === 'turboprop' ? 1.3 : 2.1), R * (kind === 'turboprop' ? 0.55 : 0.72), s.hw * 0.93);
    cab.position.set(cx, R * (kind === 'turboprop' ? 0.45 : 0.48), 0);
    if (kind === 'turboprop') {
      const wg = new THREE.BoxGeometry(0.42, 0.5, 0.05); const win = new THREE.InstancedMesh(wg, glass, 2 * 12); let n = 0; const m4 = new THREE.Matrix4();
      for (const side of [1, -1]) for (let i = 0; i < 12; i++) { m4.makeTranslation(L * 0.24 - i * 1.0, R * 0.3, side * s.hw * 0.985); win.setMatrixAt(n++, m4); }
      group.add(win);
    }
  }

  // Wings.
  const w = s.wing;
  const wingG = foil({ half: w.half, root: w.root, tip: w.tip, sweep: w.sweep, t: w.t, dihedral: w.dihedral });
  for (const g of [wingG, mirrorZ(wingG)]) { const m = mesh(g, paint); m.position.set(w.x, w.y, 0); }
  if (ac.highWing) {
    // Wing struts of a high-wing trainer.
    for (const side of [1, -1]) {
      const a = new THREE.Vector3(w.x - 0.1, -R * 0.55, side * s.hw * 0.9); const b = new THREE.Vector3(w.x - 0.25, w.y - 0.02, side * w.half * 0.55);
      const len = a.distanceTo(b); const st = mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), paint);
      st.position.copy(a).add(b).multiplyScalar(0.5); st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    }
  }
  if (kind === 'airliner' || kind === 'jet') {
    // Blended winglets.
    const wl = foil({ half: kind === 'airliner' ? 2.2 : 0.8, root: w.tip * 0.9, tip: w.tip * 0.35, sweep: w.tip * 0.7, t: 0.08, vertical: true });
    for (const side of [1, -1]) { const m = mesh(wl, accentM); m.position.set(w.x - w.sweep, w.y + w.half * Math.tan(w.dihedral), side * w.half); }
  }

  // Tail.
  const fin = foil({ half: s.fin.h, root: s.fin.root, tip: s.fin.tip, sweep: s.fin.sweep, t: 0.11, vertical: true });
  const finM = mesh(fin, accentM); finM.position.set(s.fin.x + s.fin.root / 2 - s.fin.root / 2, R * 0.5, 0);
  if (kind === 'airliner') { /* dorsal fillet */ const df = foil({ half: 1.4, root: 6, tip: 0.5, sweep: 5.5, t: 0.08, vertical: true }); const m = mesh(df, paint); m.position.set(s.fin.x + 3, R * 0.45, 0); }
  const hsY = s.tTail ? R * 0.5 + s.fin.h * 0.96 : s.hs.y;
  const hsX = s.tTail ? s.fin.x - s.fin.sweep * 0.96 : s.hs.x;
  const hs = foil({ half: s.hs.half, root: s.hs.root, tip: s.hs.tip, sweep: s.hs.sweep, t: s.hs.t, dihedral: kind === 'airliner' ? 0.12 : 0.02 });
  for (const g of [hs, mirrorZ(hs)]) { const m = mesh(g, paint); m.position.set(hsX, hsY, 0); }

  // Engines and propellers.
  const props: Craft['props'] = [];
  const blurMat = mat(new THREE.MeshBasicMaterial({ color: '#20262e', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  const propeller = (radius: number, blades: number, at: THREE.Vector3) => {
    const hub = new THREE.Group(); hub.position.copy(at); group.add(hub);
    const spinner = mesh(lathe([[radius * 0.32, 0], [radius * 0.22, radius * 0.1], [radius * 0.08, radius * 0.15], [0, radius * 0.16]]), accentM, hub);
    spinner.position.x = 0;
    const bl = new THREE.Group(); hub.add(bl);
    const bladeG = new THREE.BoxGeometry(0.06, radius, radius * 0.11); bladeG.translate(0, radius * 0.5, 0);
    for (let i = 0; i < blades; i++) { const b = mesh(bladeG, black, bl); b.rotation.x = (i / blades) * Math.PI * 2; b.rotation.y = 0.35; }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), blurMat); disc.rotation.y = Math.PI / 2; disc.visible = false; hub.add(disc);
    props.push({ blades: bl, disc });
  };
  const nacelle = (len: number, rad: number, at: THREE.Vector3, propR: number, blades: number) => {
    const n = mesh(lathe([[len * 0.5, rad * 0.55], [len * 0.42, rad * 0.95], [len * 0.2, rad], [-len * 0.2, rad * 0.9], [-len * 0.5, rad * 0.25]]), paint);
    n.position.copy(at);
    propeller(propR, blades, at.clone().add(new THREE.Vector3(len * 0.5, 0, 0)));
  };
  if (kind === 'single') propeller(0.95, 2, new THREE.Vector3(L / 2 + 0.02, -R * 0.12, 0));
  else if (kind === 'twin') for (const side of [1, -1]) nacelle(2.6, 0.36, new THREE.Vector3(w.x + 0.9, w.y + 0.08, side * 2.0), 0.95, 2);
  else if (kind === 'turboprop') for (const side of [1, -1]) nacelle(5.4, 0.62, new THREE.Vector3(w.x + 1.3, w.y - 0.45, side * 4.1), 1.95, 6);
  else if (kind === 'jet') {
    for (const side of [1, -1]) {
      const n = mesh(lathe([[1.6, 0.42], [1.45, 0.5], [0.6, 0.52], [-1.1, 0.45], [-1.6, 0.32]]), paint); n.position.set(-L * 0.24, R * 0.55, side * (s.hw + 0.62));
      const inlet = mesh(new THREE.CircleGeometry(0.4, 24), darkMetal); inlet.rotation.y = Math.PI / 2; inlet.position.set(-L * 0.24 + 1.58, R * 0.55, side * (s.hw + 0.62));
      const py = mesh(foil({ half: 0.55, root: 1.6, tip: 1.4, sweep: 0.1, t: 0.12 }), paint); py.position.set(-L * 0.24 + 0.2, R * 0.55, side > 0 ? s.hw * 0.7 : -s.hw * 0.7); if (side < 0) py.scale.z = -1;
    }
  } else {
    for (const side of [1, -1]) {
      const span = 0.34; const z = side * w.half * span; const xLe = w.x + w.root / 2 - w.sweep * span;
      const at = new THREE.Vector3(xLe + 1.7, w.y - 1.65 + w.half * span * Math.tan(w.dihedral), z);
      const n = mesh(lathe([[2.6, 1.2], [2.35, 1.32], [1.0, 1.3], [-1.6, 1.05], [-2.6, 0.62], [-3.4, 0.38]], 36), metal); n.position.copy(at);
      const lip = mesh(new THREE.TorusGeometry(1.2, 0.08, 10, 36), metal); lip.rotation.y = Math.PI / 2; lip.position.set(at.x + 2.6, at.y, at.z);
      const fan = mesh(new THREE.CircleGeometry(1.15, 36), darkMetal); fan.rotation.y = Math.PI / 2; fan.position.set(at.x + 2.3, at.y, at.z);
      const cone = mesh(lathe([[0.55, 0], [0.3, 0.22], [0, 0.32]]), metal); cone.position.set(at.x + 2.35, at.y, at.z);
      const pylon = mesh(new THREE.BoxGeometry(3.4, 1.2, 0.32), paint); pylon.position.set(at.x - 0.2, at.y + 1.05, at.z);
    }
  }

  // Landing gear (retracted in flight on aircraft that can retract it).
  const gear: THREE.Object3D[] = [];
  const groundY = -R - s.gearLen;
  const wr = kind === 'airliner' ? 0.62 : kind === 'turboprop' ? 0.42 : 0.27;
  const leg = (x: number, z: number, top: number, pair: boolean) => {
    const g = new THREE.Group(); group.add(g); gear.push(g);
    const h = top - (groundY + wr);
    const strut = mesh(new THREE.CylinderGeometry(wr * 0.16, wr * 0.16, h, 10), metal, g); strut.position.set(x, groundY + wr + h / 2, z);
    const wheelG = new THREE.CylinderGeometry(wr, wr, wr * 0.6, 20); wheelG.rotateX(Math.PI / 2);
    for (const dz of pair ? [-wr * 0.4, wr * 0.4] : [0]) { const wh = mesh(wheelG, tyre, g); wh.position.set(x, groundY + wr, z + dz); }
    if (kind === 'single') { const fair = mesh(new THREE.SphereGeometry(1, 14, 10), accentM, g); fair.scale.set(wr * 1.6, wr * 0.9, wr * 0.55); fair.position.set(x, groundY + wr * 1.05, z); }
  };
  const mainX = kind === 'airliner' ? w.x - 2.4 : kind === 'jet' ? w.x - 1.0 : w.x - 0.45;
  leg(L * (kind === 'airliner' ? 0.38 : 0.36), 0, -R * 0.3, kind === 'airliner' || kind === 'jet');
  const track = kind === 'airliner' ? 4.6 : kind === 'turboprop' ? 4.1 : kind === 'jet' ? 1.6 : 1.25;
  for (const side of [1, -1]) leg(mainX, side * track, kind === 'turboprop' ? w.y - 0.6 : kind === 'airliner' ? w.y : -R * 0.3, kind === 'airliner');

  // Navigation lights: red on the left wing tip, green on the right, white on the tail, and an anti-collision beacon.
  const lights: Craft['lights'] = [];
  const lamp = (c: string, at: THREE.Vector3, kindL: Craft['lights'][number]['kind'], r = 0.09) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r * (L / 9), 10, 8), mat(new THREE.MeshBasicMaterial({ color: c, toneMapped: false })));
    m.position.copy(at); group.add(m); lights.push({ mesh: m, kind: kindL });
  };
  const tipY = w.y + w.half * Math.tan(w.dihedral);
  lamp('#ff3b30', new THREE.Vector3(w.x - w.sweep, tipY, -w.half - 0.05), 'red');
  lamp('#34ff6a', new THREE.Vector3(w.x - w.sweep, tipY, w.half + 0.05), 'green');
  lamp('#ffffff', new THREE.Vector3(-L / 2, R * 0.35, 0), 'white');
  lamp('#ffffff', new THREE.Vector3(w.x - w.sweep - 0.05, tipY, -w.half - 0.05), 'strobe', 0.12);
  lamp('#ffffff', new THREE.Vector3(w.x - w.sweep - 0.05, tipY, w.half + 0.05), 'strobe', 0.12);
  lamp('#ff2a1a', new THREE.Vector3(0, R * 1.02, 0), 'beacon', 0.1);

  // Centre the model so that y = 0 is the middle of the fuselage, as in the 2D drawing.
  return { group, length: L, gear: s.retract ? gear : [], props, lights, materials };
}

export function disposeCraft(c: Craft) {
  c.group.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
  c.materials.forEach((m) => m.dispose());
}
