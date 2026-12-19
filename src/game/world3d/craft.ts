// Realistic aircraft for the 3D flight view, built from code like the aircraft in AFTERFALL: a lofted fuselage with
// panel lines, wings and tail surfaces with a real NACA four-digit section, hinged flaps, ailerons, elevators and
// rudder, a glazed cockpit with the pilot inside, twisted propeller blades with a blur disc, oleo landing gear with
// tyres and hubs, antennas, lights and the registration on the side. Nose along +x, up +y, span along z. Units are
// metres; the scene scales the model to the size the 2D game draws. Every mesh is tagged with the component it
// belongs to (userData.part), so the hangar viewer can name it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameAircraft } from '../../types';

export type CraftPart = 'fuselage' | 'cockpit' | 'wing' | 'aileron' | 'flap' | 'stabiliser' | 'elevator' | 'fin' | 'rudder' | 'engine' | 'gear';

export interface Craft {
  group: THREE.Group;
  /** Length of the model in metres (nose to tail). */
  length: number;
  gear: THREE.Object3D[];
  props: { blades: THREE.Object3D; disc: THREE.Mesh }[];
  /** Navigation and strobe lights, shown in low light. */
  lights: { mesh: THREE.Mesh; kind: 'red' | 'green' | 'white' | 'strobe' | 'beacon' }[];
  materials: THREE.Material[];
  /** Sets flaps (0..1), elevator input (-1 pull .. 1 push) and the time for small animations. */
  pose?: (flaps: number, elev: number, t: number) => void;
  /** Meshes by component, for the hangar viewer. */
  parts: Map<CraftPart, THREE.Mesh[]>;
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

interface FoilOpt {
  half: number; root: number; tip: number; sweep: number; t: number; dihedral?: number; vertical?: boolean;
  /** Part of the chord (0 leading edge .. 1 trailing edge) and of the span (0 root .. 1 tip) this piece covers. */
  c0?: number; c1?: number; s0?: number; s1?: number;
}
/** Leading-edge x, chord, height (dihedral) and span position of a surface at span fraction s. */
function station(o: FoilOpt, s: number) {
  const chord = o.root + (o.tip - o.root) * s;
  const le = o.root / 2 - o.sweep * s;
  const span = o.half * s;
  const lift = span * Math.tan(o.dihedral ?? 0);
  return { chord, le, span, lift };
}
/** The point on a surface's hinge line (chord fraction c, mid thickness) at span fraction s. */
function hingePoint(o: FoilOpt, c: number, s: number): THREE.Vector3 {
  const st = station(o, s); const x = st.le - c * st.chord;
  return o.vertical ? new THREE.Vector3(x, st.span, 0) : new THREE.Vector3(x, st.lift, st.span);
}

/**
 * A lifting surface, or a piece of one (a flap, an aileron, the fixed part in front of them), with an airfoil section
 * and closed ends. Chord along x, span along +z from z = 0; `vertical` turns the span to +y for a fin.
 */
function foil(o: FoilOpt): THREE.BufferGeometry {
  const c0 = o.c0 ?? 0; const c1 = o.c1 ?? 1; const s0 = o.s0 ?? 0; const s1 = o.s1 ?? 1;
  const C = 14; const S = Math.max(2, Math.round(10 * (s1 - s0)) + 1);
  const xs: number[] = [];
  for (let i = 0; i <= C; i++) { const a = (i / C) * Math.PI; xs.push(c0 + (c1 - c0) * (1 - Math.cos(a)) / 2); }
  const pos: number[] = []; const uv: number[] = []; const idx: number[] = [];
  const ring = 2 * (C + 1); // upper surface from the back of the piece forward, then the lower surface back again
  for (let j = 0; j <= S; j++) {
    const s = s0 + (s1 - s0) * (j / S);
    const st = station(o, s);
    const tk = o.t * (1 - 0.25 * s);
    for (let k = 0; k < ring; k++) {
      const upper = k <= C;
      const xi = upper ? xs[C - k] : xs[k - C - 1];
      const th = naca(Math.max(1e-4, xi), tk) * st.chord * (upper ? 1 : -1);
      const x = st.le - xi * st.chord;
      if (o.vertical) pos.push(x, st.span, th); else pos.push(x, th + st.lift, st.span);
      uv.push(xi, s);
    }
  }
  for (let j = 0; j < S; j++) for (let k = 0; k < ring; k++) {
    const a = j * ring + k; const b = j * ring + ((k + 1) % ring); const c = a + ring; const d = b + ring;
    idx.push(a, c, b, b, c, d);
  }
  // Close both ends with fans around the centre of the end section.
  const cap = (j: number, flip: boolean) => {
    let cx = 0; let cy = 0; let cz = 0;
    for (let k = 0; k < ring; k++) { cx += pos[(j * ring + k) * 3]; cy += pos[(j * ring + k) * 3 + 1]; cz += pos[(j * ring + k) * 3 + 2]; }
    const ci = pos.length / 3; pos.push(cx / ring, cy / ring, cz / ring); uv.push(0.5, j ? s1 : s0);
    for (let k = 0; k < ring; k++) { const a = j * ring + k; const b = j * ring + ((k + 1) % ring); if (flip) idx.push(b, ci, a); else idx.push(a, ci, b); }
  };
  cap(S, false); cap(0, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (o.vertical) { const a = g.index!.array as unknown as number[]; for (let i = 0; i < a.length; i += 3) { const tmp = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = tmp; } }
  g.computeVertexNormals();
  return g;
}

/** A body of revolution around x from a profile of [x, radius] points (front first), for nacelles, spinners and tyres. */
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

/** Panel lines and rivets as a normal map: seams every so often along the length and around the body, a door outline. */
function panelNormals(): THREE.DataTexture {
  const W = 512; const H = 256; const hgt = new Float32Array(W * H).fill(1);
  const line = (x0: number, y0: number, x1: number, y1: number, depth: number) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
    for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * (i / Math.max(1, n))); const y = Math.round(y0 + (y1 - y0) * (i / Math.max(1, n))); hgt[((y + H) % H) * W + ((x + W) % W)] = depth; }
  };
  for (let i = 1; i < 16; i++) line(i * 32, 0, i * 32, H - 1, 0.2); // frames
  for (let j = 1; j < 6; j++) line(0, j * 43, W - 1, j * 43, 0.3); // stringers
  line(150, 90, 150, 150, 0.05); line(190, 90, 190, 150, 0.05); line(150, 90, 190, 90, 0.05); line(150, 150, 190, 150, 0.05); // door
  for (let i = 0; i < 16; i++) for (let y = 4; y < H; y += 8) hgt[y * W + i * 32 + 3] = 0.6; // rivet rows
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const hx = hgt[y * W + ((x + 1) % W)] - hgt[y * W + ((x - 1 + W) % W)];
    const hy = hgt[((y + 1) % H) * W + x] - hgt[((y - 1 + H) % H) * W + x];
    const n = new THREE.Vector3(-hx * 1.4, -hy * 1.4, 1).normalize(); const i = (y * W + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255; data[i + 1] = (n.y * 0.5 + 0.5) * 255; data[i + 2] = (n.z * 0.5 + 0.5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, W, H); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

/**
 * The fuselage: superelliptic cross-sections along x, with the radius, the centre height and the flattening varying
 * along the length. Vertex colours carry the livery: a cheat line along the side and the paint scheme. UVs run along
 * the length and around the body, for the panel lines.
 */
/** Radius, centre height and vertical squash of the fuselage at length fraction f (0 nose, 1 tail). */
function section(s: Spec, kind: GameAircraft['kind'], f: number) {
  const { R } = s;
  const nose = kind === 'airliner' ? 0.13 : kind === 'jet' ? 0.2 : kind === 'turboprop' ? 0.1 : 0.16;
  const tailStart = kind === 'airliner' ? 0.62 : kind === 'jet' ? 0.6 : 0.5;
  let r: number; let cy = 0; let squash = 1;
  if (f < nose) { const q = f / nose; r = R * Math.sqrt(1 - (1 - q) * (1 - q)) * (kind === 'single' || kind === 'twin' ? 0.55 + 0.45 * q : 1); if (kind !== 'airliner') cy = -R * 0.18 * (1 - q); }
  else if (f < tailStart) r = R;
  else { const q = (f - tailStart) / (1 - tailStart); r = R * (1 - 0.86 * Math.pow(q, 1.25)); cy = R * 0.62 * Math.pow(q, 1.6); squash = 1 - 0.25 * q; }
  if (kind === 'single' || kind === 'twin') { if (f < nose + 0.04) r = Math.max(r, R * 0.55); }
  return { r, cy, squash, nose };
}

function fuselage(s: Spec, kind: GameAircraft['kind'], accent: THREE.Color): THREE.BufferGeometry {
  const M = 96; const N = 40; const { L, R } = s;
  const nose = section(s, kind, 0).nose;
  const pos: number[] = []; const col: number[] = []; const uv: number[] = []; const idx: number[] = [];
  const white = new THREE.Color(kind === 'airliner' ? '#f4f6f9' : '#f6f7f9');
  const belly = new THREE.Color(kind === 'airliner' ? '#b9c0ca' : '#e3e7ec');
  const dark = new THREE.Color('#1b2430');
  const accent2 = accent.clone().multiplyScalar(0.62);
  for (let i = 0; i <= M; i++) {
    const f = i / M; // 0 nose, 1 tail
    const x = L / 2 - f * L;
    const { r, cy, squash } = section(s, kind, f);
    const rw = r * s.hw / R; const rh = r * squash;
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2; const c = Math.cos(a); const sn = Math.sin(a);
      const e = kind === 'single' || kind === 'twin' ? 2.6 : 2.1;
      const yy = Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * rh; const zz = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / e) * rw;
      pos.push(x, cy + yy, zz); uv.push(f, k / N);
      // Paint: white top, grey belly, a double cheat line in the livery colours, a dark anti-glare panel before the windscreen.
      const h = c;
      let paint = h < -0.35 ? belly : white;
      if (h > -0.1 && h < 0.06 && f > nose * 0.6 && f < 0.97) paint = accent;
      if (h > -0.2 && h < -0.13 && f > nose && f < 0.9) paint = accent2;
      if (f > 0.86 && h > -0.2) paint = accent; // tail cone in the livery colour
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
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** A propeller blade along +y: twisted, tapered elliptical sections with a yellow warning tip. */
function bladeGeo(radius: number): THREE.BufferGeometry {
  const S = 12; const P = 12; const pos: number[] = []; const col: number[] = []; const idx: number[] = [];
  const black = new THREE.Color('#1b1d20'); const yellow = new THREE.Color('#f2c230');
  for (let j = 0; j <= S; j++) {
    const f = j / S; const r = radius * (0.14 + 0.86 * f);
    const chord = radius * 0.13 * (0.75 + 0.5 * Math.sin(Math.PI * Math.min(1, f * 1.2))) * (f > 0.9 ? Math.sqrt(Math.max(0.05, (1 - f) / 0.1)) : 1);
    const thick = chord * (0.28 - 0.18 * f);
    const twist = 1.05 - 0.75 * f;
    const c = f > 0.92 ? yellow : black;
    for (let k = 0; k < P; k++) {
      const a = (k / P) * Math.PI * 2; const zc = Math.cos(a) * chord / 2; const xc = Math.sin(a) * thick / 2;
      pos.push(xc * Math.cos(twist) - zc * Math.sin(twist), r, xc * Math.sin(twist) + zc * Math.cos(twist));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < S; j++) for (let k = 0; k < P; k++) { const a = j * P + k; const b = j * P + ((k + 1) % P); idx.push(a, b, a + P, b, b + P, a + P); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** A 2D canvas for a painted texture, or null where there is none (tests run without a document). */
function canvas2d(w: number, h: number): { cv: HTMLCanvasElement; c: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  return c ? { cv, c } : null;
}

/** Radial streaks for a spinning propeller's blur disc. */
function discTexture(): THREE.CanvasTexture | null {
  const k = canvas2d(256, 256); if (!k) return null; const { cv, c } = k;
  const g = c.createRadialGradient(128, 128, 10, 128, 128, 127);
  g.addColorStop(0, 'rgba(30,32,36,0.05)'); g.addColorStop(0.55, 'rgba(30,32,36,0.22)'); g.addColorStop(0.9, 'rgba(30,32,36,0.3)'); g.addColorStop(0.93, 'rgba(242,194,48,0.35)'); g.addColorStop(1, 'rgba(242,194,48,0)');
  c.fillStyle = g; c.beginPath(); c.arc(128, 128, 127, 0, 6.3); c.fill();
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2; i++) { c.save(); c.translate(128, 128); c.rotate(i * Math.PI + 0.4); const w = c.createLinearGradient(0, 0, 0, 120); w.addColorStop(0, 'rgba(0,0,0,0.0)'); w.addColorStop(1, 'rgba(0,0,0,0.35)'); c.fillStyle = w; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 128, 0, 1.2); c.closePath(); c.fill(); c.restore(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** The registration painted on the rear fuselage. */
function regTexture(text: string): THREE.CanvasTexture | null {
  const k = canvas2d(512, 128); if (!k) return null; const { cv, c } = k;
  c.clearRect(0, 0, 512, 128); c.fillStyle = '#1c2633'; c.font = 'bold 92px Arial, Helvetica, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildCraft(ac: GameAircraft, liveryHex: string): Craft {
  const kind = ac.kind; const s = SPEC[kind](!!ac.highWing);
  const accent = new THREE.Color(liveryHex);
  const group = new THREE.Group();
  const materials: THREE.Material[] = [];
  const parts = new Map<CraftPart, THREE.Mesh[]>();
  const mat = <T extends THREE.Material>(m: T) => { materials.push(m); return m; };
  const panels = panelNormals();
  const paint = mat(new THREE.MeshPhysicalMaterial({ color: '#f5f6f8', roughness: 0.3, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.1, normalMap: panels, normalScale: new THREE.Vector2(0.25, 0.25) }));
  const livery = mat(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.1, normalMap: panels, normalScale: new THREE.Vector2(0.3, 0.3) }));
  const accentM = mat(new THREE.MeshPhysicalMaterial({ color: accent, roughness: 0.3, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.1 }));
  const surface = mat(new THREE.MeshPhysicalMaterial({ color: '#eceef1', roughness: 0.36, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  const glass = mat(new THREE.MeshPhysicalMaterial({ color: '#0e1d2c', roughness: 0.03, metalness: 0.1, clearcoat: 1, envMapIntensity: 1.8, transparent: true, opacity: 0.72, depthWrite: false }));
  const metal = mat(new THREE.MeshStandardMaterial({ color: '#b3bcc6', roughness: 0.28, metalness: 0.9 }));
  const chrome = mat(new THREE.MeshStandardMaterial({ color: '#e6eaee', roughness: 0.12, metalness: 1 }));
  const darkMetal = mat(new THREE.MeshStandardMaterial({ color: '#2a3038', roughness: 0.45, metalness: 0.6 }));
  const black = mat(new THREE.MeshStandardMaterial({ color: '#16191d', roughness: 0.6, metalness: 0.1 }));
  const tyre = mat(new THREE.MeshStandardMaterial({ color: '#151617', roughness: 0.88, metalness: 0 }));
  const interior = mat(new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.8 }));
  const bladeM = mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 }));
  for (const m of [paint, livery, accentM, surface, metal, darkMetal, black]) m.side = THREE.DoubleSide;
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, part: CraftPart, parent: THREE.Object3D = group) => {
    const o = new THREE.Mesh(g, m); o.castShadow = true; o.userData.part = part; parent.add(o);
    const list = parts.get(part) ?? []; list.push(o); parts.set(part, list);
    return o;
  };
  const { L, R } = s;

  // Fuselage, registration and antennas.
  mesh(fuselage(s, kind, accent), livery, 'fuselage');
  const regTex = regTexture(`SA-${(ac.id[0] + ac.id[ac.id.length - 1]).toUpperCase()}${ac.id.length}`);
  if (regTex) {
  const regM = mat(new THREE.MeshStandardMaterial({ map: regTex, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  {
    // On the rear fuselage, where the body is still wide enough to carry it.
    const fr = kind === 'airliner' ? 0.7 : kind === 'jet' ? 0.62 : 0.6; const sec = section(s, kind, fr); const rw = sec.r * s.hw / R;
    for (const side of [1, -1]) {
      const reg = mesh(new THREE.PlaneGeometry(sec.r * 2.4, sec.r * 0.6), regM, 'fuselage');
      reg.position.set(L / 2 - fr * L, sec.cy + sec.r * 0.12, side * rw * 1.01); if (side < 0) reg.rotation.y = Math.PI;
    }
  }
  }
  const ant = new THREE.BoxGeometry(R * 0.22, R * 0.3, 0.03); ant.translate(0, R * 0.15, 0);
  const a1 = mesh(ant, black, 'fuselage'); a1.position.set(-L * 0.05, R * 0.95, 0); a1.rotation.z = 0.35;
  const a2 = mesh(ant, black, 'fuselage'); a2.position.set(-L * 0.18, -R * 0.95, 0); a2.rotation.z = Math.PI - 0.35;

  // Cockpit: glazing over a dark interior with the pilot's head and headset, and canopy frames.
  if (kind === 'airliner') {
    const wg = new THREE.BoxGeometry(0.34, 0.42, 0.05);
    const win = new THREE.InstancedMesh(wg, mat(new THREE.MeshPhysicalMaterial({ color: '#0b1724', roughness: 0.05, metalness: 0.2, clearcoat: 1 })), 2 * 30); let n = 0;
    const m4 = new THREE.Matrix4();
    for (const side of [1, -1]) for (let i = 0; i < 30; i++) { m4.makeTranslation(L * 0.3 - i * 0.95, R * 0.42, side * (R * 0.985)); win.setMatrixAt(n++, m4); }
    win.userData.part = 'fuselage'; group.add(win);
    const deck = mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2.6), glass, 'cockpit');
    deck.scale.set(R * 1.15, R * 0.5, R * 0.86); deck.position.set(L / 2 - R * 1.55, R * 0.12, 0); deck.rotation.z = -0.55; deck.renderOrder = 2;
    const door = mesh(new THREE.PlaneGeometry(0.9, 1.8), mat(new THREE.MeshBasicMaterial({ color: '#9aa3ae', transparent: true, opacity: 0.6 })), 'fuselage'); door.position.set(L * 0.36, R * 0.1, R * 0.99);
  } else {
    const len = kind === 'turboprop' ? R * 2.4 : kind === 'jet' ? R * 4.2 : R * 3.6;
    const cxA = kind === 'jet' ? L * 0.27 : kind === 'turboprop' ? L * 0.4 : L * 0.2;
    const hgt = kind === 'turboprop' ? R * 0.42 : kind === 'jet' ? R * 0.62 : R * 0.6;
    const wid = s.hw * (kind === 'turboprop' ? 0.9 : 0.86);
    // A teardrop bubble: a raked windscreen rising quickly, then a long gentle fall behind the pilot.
    const prof: [number, number][] = [];
    for (let i = 0; i <= 20; i++) { const u = i / 20; const r = u < 0.28 ? Math.sin((u / 0.28) * Math.PI / 2) : Math.pow(Math.cos(((u - 0.28) / 0.72) * Math.PI / 2), 0.8); prof.push([len * (0.5 - u), Math.max(0.001, r)]); }
    const bubble = lathe(prof, 40);
    const can = mesh(bubble, glass, 'cockpit'); can.scale.set(1, hgt, wid); can.position.set(cxA, R * (kind === 'turboprop' ? 0.5 : 0.42), 0); can.renderOrder = 2;
    const tub = mesh(new THREE.BoxGeometry(len * 0.8, hgt * 0.9, wid * 1.6), interior, 'cockpit'); tub.position.set(cxA - len * 0.05, R * 0.25, 0);
    if (kind !== 'turboprop') {
      const head = mesh(new THREE.SphereGeometry(R * 0.2, 16, 12), mat(new THREE.MeshStandardMaterial({ color: '#c99b7c', roughness: 0.7 })), 'cockpit'); head.position.set(cxA - len * 0.05, R * 0.72, R * 0.08);
      const set = mesh(new THREE.TorusGeometry(R * 0.2, R * 0.04, 8, 20, Math.PI), black, 'cockpit'); set.position.copy(head.position); set.rotation.y = Math.PI / 2;
    }
    // Frames: the windscreen bow and a rear bow, following the bubble.
    for (const u of [0.28, 0.62]) {
      const ix = Math.round(u * 20); const rr = prof[ix][1];
      const bow = mesh(new THREE.TorusGeometry(1, 0.035 / Math.max(0.3, hgt), 6, 30, Math.PI), darkMetal, 'cockpit');
      bow.scale.set(1, rr * hgt, rr * wid); bow.rotation.y = Math.PI / 2; bow.position.set(cxA + prof[ix][0], R * (kind === 'turboprop' ? 0.5 : 0.42), 0);
    }
    if (kind === 'turboprop') {
      const wg = new THREE.BoxGeometry(0.42, 0.5, 0.05); const win = new THREE.InstancedMesh(wg, mat(new THREE.MeshPhysicalMaterial({ color: '#0b1724', roughness: 0.05, metalness: 0.2, clearcoat: 1 })), 2 * 12); let n = 0; const m4 = new THREE.Matrix4();
      for (const side of [1, -1]) for (let i = 0; i < 12; i++) { m4.makeTranslation(L * 0.24 - i * 1.0, R * 0.3, side * s.hw * 0.985); win.setMatrixAt(n++, m4); }
      win.userData.part = 'fuselage'; group.add(win);
    }
  }

  // Wings: the fixed wing, then flaps (inboard) and ailerons (outboard) hinged on the trailing edge.
  const w = s.wing;
  const W: FoilOpt = { half: w.half, root: w.root, tip: w.tip, sweep: w.sweep, t: w.t, dihedral: w.dihedral };
  const HINGE = 0.74;
  const flapS = kind === 'airliner' || kind === 'turboprop' ? 0.62 : 0.56;
  const movers: { pivot: THREE.Object3D; axis: THREE.Vector3; kind: 'flap' | 'aileron' | 'elevator' | 'rudder'; sign: number }[] = [];
  /** A hinged piece: geometry built around its hinge line, on a pivot that rotates about that line. */
  const hinged = (o: FoilOpt, at: THREE.Vector3, part: CraftPart, m: THREE.Material, mirror: boolean, moverKind: typeof movers[number]['kind']) => {
    const p0 = hingePoint(o, o.c0 ?? 0, o.s0 ?? 0); const p1 = hingePoint(o, o.c0 ?? 0, o.s1 ?? 1);
    let g = foil(o); if (mirror) { g = mirrorZ(g); p0.z = -p0.z; p1.z = -p1.z; }
    g.translate(-p0.x, -p0.y, -p0.z);
    const pivot = new THREE.Group(); pivot.position.copy(p0).add(at); group.add(pivot);
    mesh(g, m, part, pivot);
    const axis = p1.clone().sub(p0).normalize();
    movers.push({ pivot, axis, kind: moverKind, sign: o.vertical ? 1 : axis.z >= 0 ? 1 : -1 });
  };
  const wingAt = new THREE.Vector3(w.x, w.y, 0);
  for (const mirror of [false, true]) {
    const fixed = foil({ ...W, c1: HINGE });
    const ft = foil({ ...W, c0: HINGE, s0: flapS, s1: flapS + 0.03 }); const tt = foil({ ...W, c0: HINGE, s0: 0.96 });
    for (const g of [fixed, ft, tt]) { const m = mesh(mirror ? mirrorZ(g) : g, paint, 'wing'); m.position.copy(wingAt); }
    hinged({ ...W, c0: HINGE + 0.005, s0: 0.04, s1: flapS }, wingAt, 'flap', surface, mirror, 'flap');
    hinged({ ...W, c0: HINGE + 0.005, s0: flapS + 0.03, s1: 0.96 }, wingAt, 'aileron', surface, mirror, 'aileron');
  }
  const wingRoot = foil({ ...W, c0: HINGE, s0: 0, s1: 0.04 }); for (const g of [wingRoot, mirrorZ(wingRoot)]) { const m = mesh(g, paint, 'wing'); m.position.copy(wingAt); }
  if (ac.highWing) {
    for (const side of [1, -1]) {
      const a = new THREE.Vector3(w.x - 0.1, -R * 0.55, side * s.hw * 0.9); const b = new THREE.Vector3(w.x - 0.25, w.y - 0.02, side * w.half * 0.55);
      const len = a.distanceTo(b); const st = mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), paint, 'wing');
      st.position.copy(a).add(b).multiplyScalar(0.5); st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    }
  }
  if (kind === 'airliner' || kind === 'jet') {
    const wl = foil({ half: kind === 'airliner' ? 2.2 : 0.8, root: w.tip * 0.9, tip: w.tip * 0.35, sweep: w.tip * 0.7, t: 0.08, vertical: true });
    for (const side of [1, -1]) { const m = mesh(wl, accentM, 'wing'); m.position.set(w.x - w.sweep, w.y + w.half * Math.tan(w.dihedral), side * w.half); }
  }
  // Pitot tube under the left wing.
  const pit = mesh(new THREE.CylinderGeometry(0.012 * L / 9, 0.012 * L / 9, 0.5 * L / 9, 6), chrome, 'wing'); pit.rotation.z = Math.PI / 2; pit.position.set(w.x + w.root * 0.45, w.y - 0.1, -w.half * 0.7);

  // Tail: fin and rudder, stabiliser and elevators.
  const F: FoilOpt = { half: s.fin.h, root: s.fin.root, tip: s.fin.tip, sweep: s.fin.sweep, t: 0.11, vertical: true };
  const finAt = new THREE.Vector3(s.fin.x, R * 0.5, 0);
  const finFixed = mesh(foil({ ...F, c1: 0.7 }), accentM, 'fin'); finFixed.position.copy(finAt);
  hinged({ ...F, c0: 0.705, s0: 0.02, s1: s.tTail ? 0.9 : 0.97 }, finAt, 'rudder', accentM, false, 'rudder');
  if (kind === 'airliner') { const df = foil({ half: 1.4, root: 6, tip: 0.5, sweep: 5.5, t: 0.08, vertical: true }); const m = mesh(df, paint, 'fin'); m.position.set(s.fin.x + 3, R * 0.45, 0); }
  const hsY = s.tTail ? R * 0.5 + s.fin.h * 0.96 : s.hs.y;
  const hsX = s.tTail ? s.fin.x - s.fin.sweep * 0.96 : s.hs.x;
  const HS: FoilOpt = { half: s.hs.half, root: s.hs.root, tip: s.hs.tip, sweep: s.hs.sweep, t: s.hs.t, dihedral: kind === 'airliner' ? 0.12 : 0.02 };
  const hsAt = new THREE.Vector3(hsX, hsY, 0);
  for (const mirror of [false, true]) {
    const g = foil({ ...HS, c1: 0.68 }); const m = mesh(mirror ? mirrorZ(g) : g, paint, 'stabiliser'); m.position.copy(hsAt);
    hinged({ ...HS, c0: 0.685, s0: 0.05, s1: 0.97 }, hsAt, 'elevator', surface, mirror, 'elevator');
  }

  // Engines and propellers.
  const props: Craft['props'] = [];
  const blurMat = mat(new THREE.MeshBasicMaterial({ map: discTexture(), color: '#ffffff', opacity: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  const propeller = (radius: number, blades: number, at: THREE.Vector3) => {
    const hub = new THREE.Group(); hub.position.copy(at); group.add(hub);
    mesh(lathe([[radius * 0.34, 0], [radius * 0.26, radius * 0.1], [radius * 0.12, radius * 0.16], [0, radius * 0.17], [-radius * 0.04, radius * 0.17]]), accentM, 'engine', hub);
    const bl = new THREE.Group(); hub.add(bl);
    const bg = bladeGeo(radius);
    for (let i = 0; i < blades; i++) { const b = mesh(bg, bladeM, 'engine', bl); b.rotation.x = (i / blades) * Math.PI * 2; }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), blurMat); disc.rotation.y = Math.PI / 2; disc.visible = false; disc.position.x = -0.02; hub.add(disc);
    props.push({ blades: bl, disc });
  };
  const nacelle = (len: number, rad: number, at: THREE.Vector3, propR: number, blades: number) => {
    const n = mesh(lathe([[len * 0.5, rad * 0.55], [len * 0.44, rad * 0.92], [len * 0.25, rad], [-len * 0.2, rad * 0.9], [-len * 0.5, rad * 0.25]], 36), paint, 'engine');
    n.position.copy(at);
    const ex = mesh(new THREE.CylinderGeometry(rad * 0.12, rad * 0.12, rad * 0.7, 10), darkMetal, 'engine'); ex.rotation.z = Math.PI / 2 + 0.3; ex.position.set(at.x + len * 0.05, at.y - rad * 0.8, at.z + rad * 0.55);
    propeller(propR, blades, at.clone().add(new THREE.Vector3(len * 0.5, 0, 0)));
  };
  if (kind === 'single') {
    propeller(0.95, 2, new THREE.Vector3(L / 2 + 0.02, -R * 0.12, 0));
    for (const side of [1, -1]) { const ex = mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.28, 10), darkMetal, 'engine'); ex.rotation.z = Math.PI / 2 + 0.5; ex.position.set(L * 0.36, -R * 0.75, side * s.hw * 0.5); }
    const intake = mesh(new THREE.BoxGeometry(0.12, 0.1, 0.36), black, 'engine'); intake.position.set(L / 2 - 0.12, -R * 0.5, 0);
  }
  else if (kind === 'twin') for (const side of [1, -1]) nacelle(2.6, 0.36, new THREE.Vector3(w.x + 0.9, w.y + 0.08, side * 2.0), 0.95, 2);
  else if (kind === 'turboprop') for (const side of [1, -1]) nacelle(5.4, 0.62, new THREE.Vector3(w.x + 1.3, w.y - 0.45, side * 4.1), 1.95, 6);
  else if (kind === 'jet') {
    for (const side of [1, -1]) {
      const at = new THREE.Vector3(-L * 0.24, R * 0.55, side * (s.hw + 0.62));
      const n = mesh(lathe([[1.6, 0.42], [1.45, 0.5], [0.6, 0.52], [-1.1, 0.45], [-1.6, 0.32]], 36), paint, 'engine'); n.position.copy(at);
      const inlet = mesh(new THREE.CircleGeometry(0.4, 24), darkMetal, 'engine'); inlet.rotation.y = Math.PI / 2; inlet.position.set(at.x + 1.58, at.y, at.z);
      const lip = mesh(new THREE.TorusGeometry(0.43, 0.05, 8, 28), metal, 'engine'); lip.rotation.y = Math.PI / 2; lip.position.set(at.x + 1.6, at.y, at.z);
      const noz = mesh(lathe([[-1.55, 0.33], [-1.9, 0.27]], 24), darkMetal, 'engine'); noz.position.copy(at);
      const py = mesh(foil({ half: 0.55, root: 1.6, tip: 1.4, sweep: 0.1, t: 0.12 }), paint, 'engine'); py.position.set(at.x + 0.2, R * 0.55, side > 0 ? s.hw * 0.7 : -s.hw * 0.7); if (side < 0) py.scale.z = -1;
    }
  } else {
    for (const side of [1, -1]) {
      const span = 0.34; const z = side * w.half * span; const xLe = w.x + w.root / 2 - w.sweep * span;
      const at = new THREE.Vector3(xLe + 1.7, w.y - 1.65 + w.half * span * Math.tan(w.dihedral), z);
      const n = mesh(lathe([[2.6, 1.2], [2.35, 1.32], [1.0, 1.3], [-1.6, 1.05], [-2.6, 0.62], [-3.4, 0.38]], 40), metal, 'engine'); n.position.copy(at);
      const cowl = mesh(lathe([[2.65, 1.22], [2.3, 1.34], [0.4, 1.33]], 40), paint, 'engine'); cowl.position.copy(at);
      const lip = mesh(new THREE.TorusGeometry(1.2, 0.08, 10, 40), metal, 'engine'); lip.rotation.y = Math.PI / 2; lip.position.set(at.x + 2.6, at.y, at.z);
      const fan = mesh(new THREE.CircleGeometry(1.15, 40), darkMetal, 'engine'); fan.rotation.y = Math.PI / 2; fan.position.set(at.x + 2.3, at.y, at.z);
      const blades = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1.05, 0.22), metal, 22); const m4 = new THREE.Matrix4(); const q4 = new THREE.Quaternion();
      for (let i = 0; i < 22; i++) { q4.setFromEuler(new THREE.Euler((i / 22) * Math.PI * 2, 0.5, 0)); m4.compose(new THREE.Vector3(at.x + 2.32, at.y, at.z).add(new THREE.Vector3(0, 0.55, 0).applyQuaternion(q4)), q4, new THREE.Vector3(1, 1, 1)); blades.setMatrixAt(i, m4); }
      blades.userData.part = 'engine'; group.add(blades);
      const cone = mesh(lathe([[0.55, 0], [0.3, 0.22], [0, 0.32]]), metal, 'engine'); cone.position.set(at.x + 2.35, at.y, at.z);
      const pylon = mesh(new THREE.BoxGeometry(3.4, 1.2, 0.32), paint, 'engine'); pylon.position.set(at.x - 0.2, at.y + 1.05, at.z);
    }
  }

  // Landing gear: oleo struts with a chrome piston, torque links, tyres with hubs (retracted in flight where it can).
  const gear: THREE.Object3D[] = [];
  const groundY = -R - s.gearLen;
  const wr = kind === 'airliner' ? 0.62 : kind === 'turboprop' ? 0.42 : 0.27;
  const tyreG = lathe([[wr * 0.3, wr * 0.55], [wr * 0.33, wr * 0.82], [wr * 0.25, wr * 0.97], [0, wr], [-wr * 0.25, wr * 0.97], [-wr * 0.33, wr * 0.82], [-wr * 0.3, wr * 0.55]], 26); tyreG.rotateY(Math.PI / 2);
  const hubG = new THREE.CylinderGeometry(wr * 0.56, wr * 0.56, wr * 0.62, 20); hubG.rotateX(Math.PI / 2);
  const leg = (x: number, z: number, top: number, pair: boolean, nose: boolean) => {
    const g = new THREE.Group(); group.add(g); gear.push(g);
    const h = top - (groundY + wr);
    const outer = mesh(new THREE.CylinderGeometry(wr * 0.19, wr * 0.19, h * 0.55, 12), darkMetal, 'gear', g); outer.position.set(x, top - h * 0.275, z);
    const piston = mesh(new THREE.CylinderGeometry(wr * 0.12, wr * 0.12, h * 0.5, 12), chrome, 'gear', g); piston.position.set(x, groundY + wr + h * 0.25, z);
    const link = mesh(new THREE.BoxGeometry(wr * 0.5, h * 0.22, wr * 0.06), darkMetal, 'gear', g); link.position.set(x + (nose ? -1 : 1) * wr * 0.2, groundY + wr + h * 0.45, z); link.rotation.z = nose ? 0.5 : -0.5;
    for (const dz of pair ? [-wr * 0.42, wr * 0.42] : [0]) {
      const t1 = mesh(tyreG, tyre, 'gear', g); t1.position.set(x, groundY + wr, z + dz);
      const hb = mesh(hubG, metal, 'gear', g); hb.position.set(x, groundY + wr, z + dz);
    }
    if (pair) { const axle = mesh(new THREE.CylinderGeometry(wr * 0.08, wr * 0.08, wr * 1.2, 8), darkMetal, 'gear', g); axle.rotation.x = Math.PI / 2; axle.position.set(x, groundY + wr, z); }
    if (kind === 'single') { const fair = mesh(new THREE.SphereGeometry(1, 18, 12), accentM, 'gear', g); fair.scale.set(wr * 1.7, wr * 0.95, wr * 0.6); fair.position.set(x - wr * 0.1, groundY + wr * 1.05, z); }
  };
  const mainX = kind === 'airliner' ? w.x - 2.4 : kind === 'jet' ? w.x - 1.0 : w.x - 0.45;
  leg(L * (kind === 'airliner' ? 0.38 : 0.36), 0, -R * 0.3, kind === 'airliner' || kind === 'jet', true);
  const track = kind === 'airliner' ? 4.6 : kind === 'turboprop' ? 4.1 : kind === 'jet' ? 1.6 : 1.25;
  for (const side of [1, -1]) leg(mainX, side * track, kind === 'turboprop' ? w.y - 0.6 : kind === 'airliner' ? w.y : -R * 0.3, kind === 'airliner', false);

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

  // Fixed parts that share a material and a component are merged into one mesh: far fewer draw calls per frame.
  {
    const groups = new Map<string, THREE.Mesh[]>();
    for (const o of [...group.children]) {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || !m.userData.part || (m.material as THREE.Material).type === 'MeshBasicMaterial') continue;
      const g = m.geometry; const sig = `${m.userData.part}|${(m.material as THREE.Material).uuid}|${Object.keys(g.attributes).sort().join(',')}|${g.index ? 1 : 0}|${m.renderOrder}`;
      const list = groups.get(sig) ?? []; list.push(m); groups.set(sig, list);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const geos = list.map((m) => { m.updateMatrix(); return m.geometry.clone().applyMatrix4(m.matrix); });
      const merged = mergeGeometries(geos, false); geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const part = list[0].userData.part as CraftPart;
      const one = new THREE.Mesh(merged, list[0].material); one.userData.part = part; one.castShadow = true; one.renderOrder = list[0].renderOrder;
      group.add(one);
      const keep = (parts.get(part) ?? []).filter((x) => !list.includes(x)); keep.push(one); parts.set(part, keep);
      for (const m of list) { group.remove(m); m.geometry.dispose(); }
    }
  }

  const q = new THREE.Quaternion();
  const pose = (flaps: number, elev: number, t: number) => {
    for (const m of movers) {
      // Positive angles move the trailing edge down (flaps, elevator pushed); the elevator rises when the pilot pulls.
      const a = m.kind === 'flap' ? flaps * 0.62 : m.kind === 'elevator' ? Math.max(-1, Math.min(1, elev)) * 0.32 : m.kind === 'aileron' ? Math.sin(t * 0.9) * 0.025 * m.sign : Math.sin(t * 0.6) * 0.03;
      q.setFromAxisAngle(m.axis, a * m.sign); m.pivot.quaternion.copy(q);
    }
  };
  pose(0, 0, 0);
  return { group, length: L, gear: s.retract ? gear : [], props, lights, materials, pose, parts };
}

export function disposeCraft(c: Craft) {
  c.group.traverse((o) => {
    const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose();
    const mt = m.material as THREE.MeshStandardMaterial | undefined;
    if (mt && !Array.isArray(mt)) { mt.map?.dispose(); mt.normalMap?.dispose(); }
  });
  c.materials.forEach((m) => m.dispose());
}
