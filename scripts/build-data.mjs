// Builds public/data/lucknow.json from raw OpenStreetMap extracts in scripts/raw.
// Data (c) OpenStreetMap contributors, ODbL 1.0. Run: node scripts/build-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW = path.join(__dirname, 'raw');
const OUT_DIR = path.join(ROOT, 'public', 'data');

// ---- Projection: local metres around central Lucknow ----
const LAT0 = 26.8555;
const LON0 = 80.93;
const MLON = 99417; // metres per degree of longitude at 26.85 N
const MLAT = 110786; // metres per degree of latitude
const BBOX = { s: 26.823, w: 80.875, n: 26.888, e: 80.985 };
const project = (lat, lon) => [round1((lon - LON0) * MLON), round1(-(lat - LAT0) * MLAT)];
function round1(v) { return Math.round(v * 10) / 10; }
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));

// ---- Seeded RNG ----
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261225);

// ---- Geometry helpers ----
// Polyline as flat array [x0,z0,x1,z1,...]
function simplifyFlat(flat, tol) {
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
  if (pts.length <= 2) return flat.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  const tol2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = -1, idx = -1;
    const ax = pts[a][0], az = pts[a][1], bx = pts[b][0], bz = pts[b][1];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0], pz = pts[i][1];
      let t = len2 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + t * dx - px, qz = az + t * dz - pz;
      const d2 = qx * qx + qz * qz;
      if (d2 > maxD) { maxD = d2; idx = i; }
    }
    if (maxD > tol2 && idx > 0) {
      keep[idx] = 1; stack.push([a, idx], [idx, b]);
    }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i][0], pts[i][1]);
  return out;
}
const flatLen = (f) => { let s = 0; for (let i = 2; i < f.length; i += 2) s += Math.hypot(f[i] - f[i - 2], f[i + 1] - f[i - 1]); return s; };
function closedRing(flat) {
  if (flat.length < 8) return false;
  const n = flat.length;
  return Math.abs(flat[0] - flat[n - 2]) < 0.2 && Math.abs(flat[1] - flat[n - 1]) < 0.2;
}
function ringArea(f) {
  let a = 0;
  for (let i = 0; i < f.length; i += 2) {
    const j = (i + 2) % f.length;
    a += f[i] * f[j + 1] - f[j] * f[i + 1];
  }
  return Math.abs(a) / 2;
}
function pointInRing(px, pz, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], zi = ring[i + 1], xj = ring[j], zj = ring[j + 1];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
// distance from point to a flat polyline
function distToPolyline(px, pz, f) {
  let best = Infinity;
  for (let i = 2; i < f.length; i += 2) {
    const ax = f[i - 2], az = f[i - 1], bx = f[i], bz = f[i + 1];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    let t = len2 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d2 = (ax + t * dx - px) ** 2 + (az + t * dz - pz) ** 2;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}
function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}
// minimum-area oriented rectangle of a ring -> {cx, cz, w, d, rot} (rot = angle of w axis)
function obbFromRing(ring) {
  const pts = [];
  for (let i = 0; i < ring.length; i += 2) pts.push([ring[i], ring[i + 1]]);
  const hull = convexHull(pts);
  if (hull.length < 3) {
    // degenerate: use bbox of points
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: Math.max(1, x1 - x0), d: Math.max(1, z1 - z0), rot: 0 };
  }
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const c = Math.cos(-ang), s = Math.sin(-ang);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of hull) {
      const u = x * c - z * s, v = x * s + z * c;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, ang, u0, u1, v0, v1 };
  }
  const c = Math.cos(best.ang), s = Math.sin(best.ang);
  const uc = (best.u0 + best.u1) / 2, vc = (best.v0 + best.v1) / 2;
  const cx = uc * c - vc * s, cz = uc * s + vc * c;
  return { cx, cz, w: best.u1 - best.u0, d: best.v1 - best.v0, rot: best.ang };
}

// ---- 1. Roads ----
const ROAD_CLASSES = ['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service'];
const ROAD_ALIAS = { motorway: 'trunk', motorway_link: 'trunk', trunk_link: 'trunk', primary_link: 'secondary', secondary_link: 'secondary', tertiary_link: 'tertiary' };
const ROAD_WIDTH = { trunk: 16, primary: 13, secondary: 11, tertiary: 9, unclassified: 7, residential: 6.5, living_street: 5, service: 4.5 };
const ROAD_TOL = { trunk: 2.5, primary: 2.2, secondary: 2, tertiary: 1.8, unclassified: 1.5, residential: 1.3, living_street: 1.1, service: 1.0 };

const roadsRaw = readJson('roads.json').elements;
const roads = [];
const roadSegs = []; // for keepout checks: {ax, az, bx, bz, hw}
for (const el of roadsRaw) {
  const t = el.tags || {};
  let cls = t.highway;
  cls = ROAD_ALIAS[cls] || cls;
  if (!ROAD_CLASSES.includes(cls)) continue;
  if (!el.geometry || el.geometry.length < 2) continue;
  let flat = [];
  for (const g of el.geometry) flat.push(...project(g.lat, g.lon));
  flat = simplifyFlat(flat, ROAD_TOL[cls]);
  if (flat.length < 4) continue;
  const name = (t.name || '').trim();
  roads.push({ c: cls, n: name, p: flat });
  const hw = ROAD_WIDTH[cls] / 2;
  for (let i = 2; i < flat.length; i += 2) roadSegs.push({ ax: flat[i - 2], az: flat[i - 1], bx: flat[i], bz: flat[i + 1], hw, cls });
}
console.log('roads', roads.length, 'segments', roadSegs.length);

// ---- 2. Water ----
const waterRaw = readJson('water.json').elements;
const waterPolys = [];
const waterLines = [];
{
  const tryPoly = (geom) => {
    if (!geom || geom.length < 4) return false;
    let flat = [];
    for (const g of geom) flat.push(...project(g.lat, g.lon));
    flat = simplifyFlat(flat, 3);
    if (!closedRing(flat) || ringArea(flat) < 60) return false;
    waterPolys.push(flat);
    return true;
  };
  for (const el of waterRaw) {
    const t = el.tags || {};
    if (el.type === 'relation') {
      for (const m of el.members || []) if (m.role === 'outer' && m.geometry) tryPoly(m.geometry);
      continue;
    }
    if (!el.geometry) continue;
    if (t.natural === 'water') { tryPoly(el.geometry); }
    else if (t.waterway === 'river' || t.waterway === 'canal' || t.waterway === 'stream') {
      let flat = [];
      for (const g of el.geometry) flat.push(...project(g.lat, g.lon));
      flat = simplifyFlat(flat, 2);
      if (flat.length < 4) continue;
      waterLines.push({ w: t.waterway === 'river' ? 34 : t.waterway === 'canal' ? 12 : 4, p: flat });
    }
  }
}
console.log('water polys', waterPolys.length, 'lines', waterLines.length, 'area', Math.round(waterPolys.reduce((s, r) => s + ringArea(r), 0)));

// ---- 3. Green ----
const greenRaw = readJson('green.json').elements;
const greenPolys = [];
{
  const tryAdd = (geom) => {
    if (!geom || geom.length < 4) return;
    let flat = [];
    for (const g of geom) flat.push(...project(g.lat, g.lon));
    flat = simplifyFlat(flat, 3);
    if (!closedRing(flat) || ringArea(flat) < 80) return;
    greenPolys.push(flat);
  };
  for (const el of greenRaw) {
    if (el.type === 'relation') { for (const m of el.members || []) if (m.role === 'outer' && m.geometry) tryAdd(m.geometry); }
    else tryAdd(el.geometry);
  }
}
console.log('green polys', greenPolys.length);

// ---- 4. Rail ----
const railRaw = readJson('rail.json').elements;
const rails = [];
for (const el of railRaw) {
  if (!el.geometry || el.geometry.length < 2) continue;
  let flat = [];
  for (const g of el.geometry) flat.push(...project(g.lat, g.lon));
  flat = simplifyFlat(flat, 2);
  if (flat.length >= 4) rails.push(flat);
}
console.log('rail ways', rails.length);

// ---- 5. Landmarks ----
const LANDMARKS = [
  { id: 'rumi', name: 'Rumi Darwaza', sub: 'The grand gateway of Awadh', fact: 'Built in 1784 under Nawab Asaf-ud-Daula, Rumi Darwaza is about 18 m high and is also called the Turkish Gate.', lat: 26.87122, lon: 80.91221, kind: 'gate' },
  { id: 'bara', name: 'Bara Imambara', sub: 'Asafi Imambara hall', fact: 'Built in 1784 as famine relief work, its central hall is one of the largest arched halls in the world and has no pillars.', lat: 26.86966, lon: 80.91351, kind: 'imambara' },
  { id: 'chhota', name: 'Chhota Imambara', sub: 'Husainabad Imambara', fact: 'Built by Nawab Muhammad Ali Shah in 1838. The white dome and gold work made it known as the Palace of Lights.', lat: 26.87368, lon: 80.90434, kind: 'imambara_small' },
  { id: 'clock', name: 'Husainabad Clock Tower', sub: 'Ghanta Ghar', fact: 'Finished in 1881, this 67 m tower is one of the tallest clock towers in India.', lat: 26.874, lon: 80.90801, kind: 'clocktower' },
  { id: 'charbagh', name: 'Charbagh Railway Station', sub: 'Lucknow Junction', fact: 'Opened in 1926, its domes and minarets make it one of the most photogenic railway stations in India.', lat: 26.83242, lon: 80.92311, kind: 'station' },
  { id: 'ganj', name: 'Hazratganj', sub: 'The heart of Lucknow', fact: 'The city\u2019s main shopping street, laid out in the 1820s by Nawab Saadat Ali Khan and named after Hazrat Ali.', lat: 26.84753, lon: 80.9432, kind: 'ganj' },
  { id: 'ambedkar', name: 'Ambedkar Memorial Park', sub: 'Samajik Parivartan Prateek Sthal', fact: 'A 107-acre park in Gomti Nagar, opened in 2008, built with red sandstone from Rajasthan.', lat: 26.8456, lon: 80.8925, kind: 'memorial' },
  { id: 'residency', name: 'The Residency', sub: 'British Residency of 1857', fact: 'The ruined walls of this compound still carry marks from the Siege of Lucknow in 1857.', lat: 26.863, lon: 80.925, kind: 'residency' },
  { id: 'martiniere', name: 'La Martini\u00e8re College', sub: 'Boys\u2019 school since 1845', fact: 'The grand palace was built by Major General Claude Martin in the 1790s, and the school opened in 1845.', lat: 26.83968, lon: 80.96275, kind: 'palace' },
  { id: 'zoo', name: 'Lucknow Zoo', sub: 'Nawab Wajid Ali Shah Zoological Garden', fact: 'Opened in 1921, the zoo has over 100 species of animals on about 30 acres along the Gomti.', lat: 26.8535, lon: 80.94, kind: 'zoo' },
  { id: 'dilkusha', name: 'Dilkusha Kothi', sub: 'The \u201cHeart\u2019s Delight\u201d palace', fact: 'A late 18th-century royal hunting lodge built in the style of an English country house.', lat: 26.8425, lon: 80.931, kind: 'palace' },
  { id: 'najaf', name: 'Shah Najaf Imambara', sub: 'The golden dome near the river', fact: 'Built by Nawab Ghazi-ud-Din Haider in the early 1800s and modelled on the shrine of Hazrat Ali in Najaf, Iraq.', lat: 26.85843, lon: 80.94623, kind: 'golddome' },
];
const landmarks = LANDMARKS.map((l) => {
  const [x, z] = project(l.lat, l.lon);
  return { ...l, x, z };
});

// ---- 6. Buildings (real OSM footprints as oriented boxes) ----
const BUILDING_COLORS = ['#d9c5a7', '#ddceb4', '#cdb391', '#d4b39a', '#c9ada2', '#d6c3a4', '#bfb29f', '#d2b78d', '#c5b8a5', '#dfccad', '#d6b092', '#cbb79c', '#dcc3a8', '#c2ad94'];
const DEFAULT_HEIGHT = { apartments: 12, commercial: 10, train_station: 14, school: 9, hospital: 12, residential: 7, house: 5, retail: 6, temple: 10, warehouse: 8, public: 9, college: 10, university: 11, hotel: 14, office: 12, mosque: 9, church: 10 };
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

const buildings = []; // [cx, cz, w, d, rot, height, colorIndex]
{
  const files = fs.readdirSync(RAW).filter((f) => /^bld_\d_\d\.json$/.test(f)).sort();
  const seen = new Set();
  for (const f of files) {
    for (const el of readJson(f).elements || []) {
      if (seen.has(el.id)) continue; seen.add(el.id);
      const t = el.tags || {};
      const btype = t.building;
      if (!el.geometry || el.geometry.length < 3) continue;
      if (['roof', 'construction', 'garage', 'garages', 'carport', 'hut', 'shed', 'greenhouse', 'kiosk', 'toilets'].includes(btype)) continue;
      let flat = [];
      for (const g of el.geometry) flat.push(...project(g.lat, g.lon));
      const area = ringArea(flat);
      if (area < 25) continue;
      const o = obbFromRing(flat);
      if (o.w < 2 || o.d < 2) continue;
      // Too close to a landmark model: the landmark model stands in its place.
      let nearLandmark = false;
      for (const l of landmarks) if (Math.hypot(l.x - o.cx, l.z - o.cz) < 40) { nearLandmark = true; break; }
      if (nearLandmark) continue;
      let h = 0;
      if (t.height) { const m = String(t.height).match(/[\d.]+/); if (m) h = parseFloat(m[0]); }
      if (!h && t['building:levels']) { const m = String(t['building:levels']).match(/[\d.]+/); if (m) h = parseFloat(m[0]) * 3.3; }
      if (!h) h = DEFAULT_HEIGHT[btype] || 6;
      const hv = hashStr('h' + el.id) / 4294967296;
      h = Math.max(3.5, Math.min(45, h * (0.9 + hv * 0.25)));
      const col = hashStr('c' + el.id) % BUILDING_COLORS.length;
      buildings.push([round1(o.cx), round1(o.cz), round1(o.w), round1(o.d), Math.round(o.rot * 1000) / 1000, round1(h), col]);
    }
  }
}
console.log('OSM buildings', buildings.length);

// ---- 7. Filler buildings along smaller roads (procedural, not survey data) ----
{
  const CELL = 50;
  const grid = new Map();
  const key = (ix, iz) => ix + ',' + iz;
  const addToGrid = (g, x, z, item) => {
    const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
    let a = g.get(k); if (!a) g.set(k, (a = [])); a.push(item);
  };
  // road keepout grid
  const roadGrid = new Map();
  for (const s of roadSegs) {
    const x0 = Math.min(s.ax, s.bx) - 30, x1 = Math.max(s.ax, s.bx) + 30;
    const z0 = Math.min(s.az, s.bz) - 30, z1 = Math.max(s.az, s.bz) + 30;
    for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++)
      for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
        const k = key(ix, iz); let a = roadGrid.get(k); if (!a) roadGrid.set(k, (a = [])); a.push(s);
      }
  }
  const distToRoad = (x, z) => {
    // search 3x3 cells
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = Infinity;
    for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const a = roadGrid.get(key(ix, iz)); if (!a) continue;
      for (const s of a) {
        const dx = s.bx - s.ax, dz = s.bz - s.az, len2 = dx * dx + dz * dz;
        let t = len2 ? ((x - s.ax) * dx + (z - s.az) * dz) / len2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(s.ax + t * dx - x, s.az + t * dz - z) - s.hw;
        if (d < best) best = d;
      }
    }
    return best;
  };
  // building hash: [x, z, radius]
  const bldGrid = new Map();
  const bldRadius = (w, d) => Math.hypot(w, d) / 2;
  for (const b of buildings) addToGrid(bldGrid, b[0], b[1], b);
  const nearBuilding = (x, z, r) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const a = bldGrid.get(key(ix, iz)); if (!a) continue;
      for (const b of a) {
        if (Math.hypot(b[0] - x, b[1] - z) < r + bldRadius(b[2], b[3]) + 2.5) return true;
      }
    }
    return false;
  };
  const waterLineFlat = waterLines.map((w) => ({ f: w.p, hw: w.w / 2 }));
  const inWater = (x, z, margin = 8) => {
    for (const p of waterPolys) if (pointInRing(x, z, p)) return true;
    for (const w of waterLineFlat) if (distToPolyline(x, z, w.f) < w.hw + margin) return true;
    return false;
  };
  const railClear = (x, z) => { for (const f of rails) if (distToPolyline(x, z, f) < 12) return true; return false; };
  const lmClear = (x, z) => { for (const l of landmarks) if (Math.hypot(l.x - x, l.z - z) < 75) return true; return false; };
  // bounds
  let xs = Infinity, xe = -Infinity, zs = Infinity, ze = -Infinity;
  for (const l of landmarks) { xs = Math.min(xs, l.x); xe = Math.max(xe, l.x); zs = Math.min(zs, l.z); ze = Math.max(ze, l.z); }
  const inBounds = (x, z) => x > (LON0 - BBOX.w) * 0 + ((BBOX.w - LON0) * MLON) + 40 && x < ((BBOX.e - LON0) * MLON) - 40 && z > (-(BBOX.n - LAT0) * MLAT) + 40 && z < (-(BBOX.s - LAT0) * MLAT) - 40;

  const FILLER_MAX = 7500;
  let placed = 0;
  const fillerRoads = roads.filter((r) => ['tertiary', 'residential', 'living_street', 'unclassified'].includes(r.c));
  // shuffle deterministically
  for (let i = fillerRoads.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [fillerRoads[i], fillerRoads[j]] = [fillerRoads[j], fillerRoads[i]]; }
  for (const r of fillerRoads) {
    if (placed >= FILLER_MAX) break;
    if (r.c === 'service') continue;
    const hw = ROAD_WIDTH[r.c] / 2;
    // walk the polyline
    let nextAt = 6 + rand() * 8;
    let acc = 0;
    for (let i = 2; i < r.p.length && placed < FILLER_MAX; i += 2) {
      const ax = r.p[i - 2], az = r.p[i - 1], bx = r.p[i], bz = r.p[i + 1];
      const dx = bx - ax, dz = bz - az, segLen = Math.hypot(dx, dz);
      if (segLen < 0.5) continue;
      const ux = dx / segLen, uz = dz / segLen;
      const ang = Math.atan2(uz, ux);
      while (nextAt <= acc + segLen && placed < FILLER_MAX) {
        const t = nextAt - acc;
        const x = ax + ux * t, z = az + uz * t;
        nextAt += 0; // set later
        const side = rand() < 0.5 ? 1 : -1;
        const w = 8 + rand() * 14; // frontage along road
        const d = 7 + rand() * 7; // depth away from road
        const setback = 4 + rand() * 2;
        const off = hw + setback + d / 2;
        const cx = x - uz * side * off, cz = z + ux * side * off;
        const rot = ang + (rand() - 0.5) * 0.08;
        let ok = inBounds(cx, cz) && !inWater(cx, cz) && !railClear(cx, cz) && !lmClear(cx, cz);
        if (ok) {
          // corners must stay clear of every road
          const c = Math.cos(rot), s = Math.sin(rot);
          for (const [sx, sz] of [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
            const px = cx + sx * c - sz * s, pz = cz + sx * s + sz * c;
            if (distToRoad(px, pz) < 2.5) { ok = false; break; }
          }
        }
        if (ok && nearBuilding(cx, cz, Math.hypot(w, d) / 2)) ok = false;
        if (ok) {
          const roll = rand();
          const h = roll < 0.55 ? 4.5 + rand() * 5 : roll < 0.85 ? 9 + rand() * 6 : 15 + rand() * 9;
          const col = Math.floor(rand() * BUILDING_COLORS.length);
          const b = [round1(cx), round1(cz), round1(w), round1(d), Math.round(rot * 1000) / 1000, round1(h), col];
          buildings.push(b); addToGrid(bldGrid, cx, cz, b); placed++;
        }
        nextAt += w + 1.5 + rand() * 4;
      }
      acc += segLen;
    }
  }
  console.log('filler buildings', placed);
}

// ---- 8. Output ----
const allX = [], allZ = [];
for (const r of roads) for (let i = 0; i < r.p.length; i += 2) { allX.push(r.p[i]); allZ.push(r.p[i + 1]); }
const bbox = [round1(Math.min(...allX)), round1(Math.min(...allZ)), round1(Math.max(...allX)), round1(Math.max(...allZ))];

const data = {
  meta: {
    city: 'Lucknow',
    lat0: LAT0, lon0: LON0, mLon: MLON, mLat: MLAT,
    bbox,
    attribution: 'Map data (c) OpenStreetMap contributors, ODbL 1.0',
    generated: new Date().toISOString().slice(0, 10),
    note: 'Real roads, water, parks, rail and some buildings from OpenStreetMap. Extra buildings are generated filler, not survey data.',
  },
  widths: ROAD_WIDTH,
  colors: BUILDING_COLORS,
  roads,
  water: { polys: waterPolys, lines: waterLines },
  green: greenPolys,
  rail: rails,
  buildings,
  landmarks,
};
fs.mkdirSync(OUT_DIR, { recursive: true });
const outFile = path.join(OUT_DIR, 'lucknow.json');
fs.writeFileSync(outFile, JSON.stringify(data));
const st = fs.statSync(outFile);
console.log('wrote', outFile, (st.size / 1e6).toFixed(2), 'MB');
console.log('bbox', bbox, 'buildings total', buildings.length);
console.log('landmark extents', landmarks.map((l) => `${l.id}:${l.x},${l.z}`).join(' '));
