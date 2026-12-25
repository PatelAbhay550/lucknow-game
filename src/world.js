// Builds the three.js world from the Lucknow map data.
import * as THREE from 'three';

const ROAD_COLORS = {
  trunk: '#5d5650', primary: '#645d56', secondary: '#6b645c', tertiary: '#726a61',
  unclassified: '#797167', residential: '#80786d', living_street: '#8b8276', service: '#958c7f',
};
const ROAD_Y = {
  service: 0.18, living_street: 0.21, residential: 0.24, unclassified: 0.27,
  tertiary: 0.30, secondary: 0.33, primary: 0.36, trunk: 0.39,
};
const COL_CELL = 48;
const ROAD_CELL = 128;

// ---------- Flat polygon helpers ----------
function pushFlatPolys(positions, indices, polys, y) {
  const v2 = (x, z) => new THREE.Vector2(x, z);
  for (const ring of polys) {
    let r = ring;
    // drop closing duplicate point if present
    if (r.length >= 8 && Math.abs(r[0] - r[r.length - 2]) < 0.05 && Math.abs(r[1] - r[r.length - 1]) < 0.05) {
      r = r.slice(0, r.length - 2);
    }
    if (r.length < 6) continue;
    const contour = [];
    for (let i = 0; i < r.length; i += 2) contour.push(v2(r[i], r[i + 1]));
    let tris;
    try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch { continue; }
    const base = positions.length / 3;
    for (const p of contour) positions.push(p.x, y, p.y);
    for (const t of tris) indices.push(base + t[0], base + t[1], base + t[2]);
  }
}

// ---------- Ribbon (thick polyline) helper ----------
function pushRibbon(positions, indices, flat, width, y) {
  const n = flat.length / 2;
  if (n < 2) return;
  const hw = width / 2;
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = i > 0 ? pts[i - 1] : null;
    const next = i < n - 1 ? pts[i + 1] : null;
    let d1x = 0, d1z = 0, d2x = 0, d2z = 0;
    if (prev) { const dx = p[0] - prev[0], dz = p[1] - prev[1], l = Math.hypot(dx, dz) || 1; d1x = dx / l; d1z = dz / l; }
    if (next) { const dx = next[0] - p[0], dz = next[1] - p[1], l = Math.hypot(dx, dz) || 1; d2x = dx / l; d2z = dz / l; }
    let tx, tz, miter = 1;
    if (prev && next) {
      tx = d1x + d2x; tz = d1z + d2z;
      const tl = Math.hypot(tx, tz);
      if (tl < 1e-4) { tx = d1x; tz = d1z; } else { tx /= tl; tz /= tl; }
      // normal of the first segment vs miter normal
      const n1x = -d1z, n1z = d1x;
      const nx = -tz, nz = tx;
      const cosHalf = nx * n1x + nz * n1z;
      miter = 1 / Math.max(0.45, cosHalf);
      if (miter > 2.2) miter = 2.2;
    } else if (prev) { tx = d1x; tz = d1z; } else { tx = d2x; tz = d2z; }
    const nx = -tz, nz = tx;
    const off = hw * miter;
    L.push([p[0] + nx * off, p[1] + nz * off]);
    R.push([p[0] - nx * off, p[1] - nz * off]);
  }
  // dedupe very close consecutive vertices
  const base = positions.length / 3;
  for (let i = 0; i < n; i++) {
    positions.push(L[i][0], y, L[i][1], R[i][0], y, R[i][1]);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
}

function meshFrom(positions, indices, color, opts = {}) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({ color, side: opts.double ? THREE.DoubleSide : THREE.FrontSide, fog: opts.fog !== false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

export function buildWorld(data, scene) {
  const group = new THREE.Group();
  group.name = 'lucknow';
  scene.add(group);

  const bbox = data.meta.bbox; // [xmin, zmin, xmax, zmax]
  const cxWorld = (bbox[0] + bbox[2]) / 2, czWorld = (bbox[1] + bbox[3]) / 2;
  const spanX = bbox[2] - bbox[0], spanZ = bbox[3] - bbox[1];

  // ----- Ground -----
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60000, 60000),
    new THREE.MeshBasicMaterial({ color: '#9f8a6d' })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cxWorld, 0, czWorld);
  group.add(ground);

  // ----- Parks / green -----
  {
    const pos = [], idx = [];
    pushFlatPolys(pos, idx, data.green, 0.06);
    if (idx.length) group.add(meshFrom(pos, idx, '#76934f', { double: true }));
  }

  // ----- Water polygons -----
  {
    const pos = [], idx = [];
    pushFlatPolys(pos, idx, data.water.polys, 0.10);
    if (idx.length) group.add(meshFrom(pos, idx, '#4c84a1', { double: true }));
  }
  // ----- River / canal ribbons -----
  {
    const pos = [], idx = [];
    for (const w of data.water.lines) pushRibbon(pos, idx, w.p, w.w, 0.14);
    if (idx.length) group.add(meshFrom(pos, idx, '#4c84a1', { double: true }));
  }

  // ----- Roads, grouped by class -----
  const byClass = new Map();
  for (const r of data.roads) {
    let a = byClass.get(r.c); if (!a) byClass.set(r.c, (a = []));
    a.push(r);
  }
  for (const [cls, list] of byClass) {
    const pos = [], idx = [];
    const w = data.widths[cls] || 6;
    const y = ROAD_Y[cls] ?? 0.2;
    for (const r of list) pushRibbon(pos, idx, r.p, w, y);
    if (idx.length) group.add(meshFrom(pos, idx, ROAD_COLORS[cls] || '#8a8379', { double: true }));
  }

  // ----- Rail -----
  {
    const pos = [], idx = [];
    for (const f of data.rail) pushRibbon(pos, idx, f, 2.6, 0.42);
    if (idx.length) group.add(meshFrom(pos, idx, '#4c4038', { double: true }));
  }

  // ----- Buildings (instanced boxes) -----
  const buildings = data.buildings;
  {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(geo, mat, buildings.length);
    inst.frustumCulled = false;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const color = new THREE.Color();
    const palette = data.colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i]; // [cx, cz, w, d, rot, height, colorIndex]
      q.setFromAxisAngle(yAxis, -b[4]);
      p.set(b[0], 0, b[1]);
      s.set(b[2], b[5], b[3]);
      m.compose(p, q, s);
      inst.setMatrixAt(i, m);
      color.copy(palette[b[6] % palette.length]);
      // small deterministic shade variation
      const v = 0.9 + ((i * 2654435761) >>> 0) % 1000 / 5000;
      color.multiplyScalar(v);
      inst.setColorAt(i, color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  // ----- Collision grid -----
  const colGrid = new Map();
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const r = Math.hypot(b[2], b[3]) / 2;
    const x0 = Math.floor((b[0] - r) / COL_CELL), x1 = Math.floor((b[0] + r) / COL_CELL);
    const z0 = Math.floor((b[1] - r) / COL_CELL), z1 = Math.floor((b[1] + r) / COL_CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = ix + ',' + iz;
      let a = colGrid.get(k); if (!a) colGrid.set(k, (a = [])); a.push(i);
    }
  }

  function collide(x, z, rad) {
    let hit = false;
    for (let iter = 0; iter < 2; iter++) {
      const cx = Math.floor(x / COL_CELL), cz = Math.floor(z / COL_CELL);
      for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
        const arr = colGrid.get(ix + ',' + iz);
        if (!arr) continue;
        for (let k = 0; k < arr.length; k++) {
          const b = buildings[arr[k]];
          const dx = x - b[0], dz = z - b[1];
          const c = Math.cos(b[4]), s = Math.sin(b[4]);
          let u = dx * c + dz * s;
          let v = -dx * s + dz * c;
          const hu = b[2] / 2 + rad, hv = b[3] / 2 + rad;
          if (Math.abs(u) < hu && Math.abs(v) < hv) {
            hit = true;
            const pu = hu - Math.abs(u), pv = hv - Math.abs(v);
            if (pu < pv) u += (u >= 0 ? 1 : -1) * pu; else v += (v >= 0 ? 1 : -1) * pv;
            x = b[0] + u * c - v * s;
            z = b[1] + u * s + v * c;
          }
        }
      }
    }
    return { x, z, hit };
  }

  // ----- Road grid for nearest-road lookup -----
  const roadGrid = new Map();
  const segs = [];
  for (const r of data.roads) {
    const hw = (data.widths[r.c] || 6) / 2;
    for (let i = 2; i < r.p.length; i += 2) {
      const s = { ax: r.p[i - 2], az: r.p[i - 1], bx: r.p[i], bz: r.p[i + 1], hw, cls: r.c, name: r.n || '' };
      const si = segs.length; segs.push(s);
      const x0 = Math.floor((Math.min(s.ax, s.bx) - hw) / ROAD_CELL), x1 = Math.floor((Math.max(s.ax, s.bx) + hw) / ROAD_CELL);
      const z0 = Math.floor((Math.min(s.az, s.bz) - hw) / ROAD_CELL), z1 = Math.floor((Math.max(s.az, s.bz) + hw) / ROAD_CELL);
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
        const k = ix + ',' + iz;
        let a = roadGrid.get(k); if (!a) roadGrid.set(k, (a = [])); a.push(si);
      }
    }
  }

  function nearestRoad(x, z) {
    const cx = Math.floor(x / ROAD_CELL), cz = Math.floor(z / ROAD_CELL);
    let best = null, bestD = Infinity;
    for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const arr = roadGrid.get(ix + ',' + iz);
      if (!arr) continue;
      for (let k = 0; k < arr.length; k++) {
        const s = segs[arr[k]];
        const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
        let t = l2 ? ((x - s.ax) * dx + (z - s.az) * dz) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = s.ax + t * dx, pz = s.az + t * dz;
        const d = Math.hypot(x - px, z - pz) - s.hw;
        if (d < bestD) {
          bestD = d;
          const l = Math.sqrt(l2) || 1;
          best = { x: px, z: pz, dx: dx / l, dz: dz / l, dist: d, name: s.name, cls: s.cls };
        }
      }
    }
    return best;
  }

  return { group, collide, nearestRoad, bbox, center: [cxWorld, czWorld], span: [spanX, spanZ], buildingsCount: buildings.length };
}
