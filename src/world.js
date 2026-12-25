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
    new THREE.MeshBasicMaterial({ color: '#9f8a6d', polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cxWorld, 0, czWorld);
  group.add(ground);

  // ----- Parks / green -----
  {
    const pos = [], idx = [];
    pushFlatPolys(pos, idx, data.green, 0.12);
    if (idx.length) group.add(meshFrom(pos, idx, '#76934f', { double: true }));
  }

  // ----- Water polygons -----
  {
    const pos = [], idx = [];
    pushFlatPolys(pos, idx, data.water.polys, 0.15);
    if (idx.length) group.add(meshFrom(pos, idx, '#4c84a1', { double: true }));
  }
  // ----- River / canal ribbons -----
  {
    const pos = [], idx = [];
    for (const w of data.water.lines) pushRibbon(pos, idx, w.p, w.w, 0.17);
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

  // ----- Lane dashes on main roads -----
  {
    const pos = [], idx = [];
    for (const r of data.roads) {
      const cls = r.c;
      if (cls !== 'trunk' && cls !== 'primary' && cls !== 'secondary') continue;
      const y = (ROAD_Y[cls] ?? 0.33) + 0.05;
      const dashW = cls === 'trunk' ? 0.30 : 0.24;
      const dashL = 3.2, gap = 4.2;
      let travelled = 0, nextStart = 0;
      for (let i = 2; i < r.p.length; i += 2) {
        const ax = r.p[i - 2], az = r.p[i - 1], bx = r.p[i], bz = r.p[i + 1];
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 0.01) continue;
        const ux = dx / len, uz = dz / len, nx = -uz, nz = ux;
        let s = nextStart;
        while (s < travelled + len) {
          const e = Math.min(travelled + len, s + dashL);
          const t0 = s - travelled, t1 = e - travelled;
          if (t1 > t0 + 0.2) {
            const hw = dashW / 2;
            const x0 = ax + ux * t0, z0 = az + uz * t0, x1 = ax + ux * t1, z1 = az + uz * t1;
            const base = pos.length / 3;
            pos.push(x0 + nx * hw, y, z0 + nz * hw, x0 - nx * hw, y, z0 - nz * hw, x1 + nx * hw, y, z1 + nz * hw, x1 - nx * hw, y, z1 - nz * hw);
            idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
          }
          s += dashL + gap;
        }
        nextStart = s;
        travelled += len;
      }
    }
    if (idx.length) {
      const m = meshFrom(pos, idx, '#e6dcc6', { double: true, fog: true });
      m.material.transparent = true; m.material.opacity = 0.72; m.material.depthWrite = false;
      group.add(m);
    }
  }

  // ----- Buildings (merged geometry: windowed walls + flat roofs) -----
  const buildings = data.buildings;
  {
    // Facade tile: one floor and one window, tinted per building by vertex colour.
    const fc = document.createElement('canvas');
    fc.width = 96; fc.height = 96;
    const fx = fc.getContext('2d');
    fx.fillStyle = '#f5f1e8'; fx.fillRect(0, 0, 96, 96);
    fx.fillStyle = '#e2dbcd'; fx.fillRect(0, 87, 96, 9);
    fx.fillStyle = '#d5cdbd'; fx.fillRect(17, 19, 62, 62);
    const gr = fx.createLinearGradient(0, 24, 0, 77);
    gr.addColorStop(0, '#3c4a54'); gr.addColorStop(1, '#60727f');
    fx.fillStyle = gr; fx.fillRect(22, 24, 52, 52);
    fx.fillStyle = 'rgba(255,255,255,0.16)'; fx.beginPath(); fx.moveTo(22, 24); fx.lineTo(46, 24); fx.lineTo(22, 58); fx.closePath(); fx.fill();
    fx.fillStyle = '#d5cdbd'; fx.fillRect(46, 24, 3, 52); fx.fillRect(22, 48, 52, 3);
    fx.fillStyle = '#eae4d8'; fx.fillRect(15, 79, 66, 5);
    const facade = new THREE.CanvasTexture(fc);
    facade.wrapS = facade.wrapT = THREE.RepeatWrapping;
    facade.colorSpace = THREE.SRGBColorSpace;
    facade.anisotropy = 4;

    const wPos = [], wNor = [], wUV = [], wCol = [];
    const rPos = [], rNor = [], rCol = [];
    const palette = data.colors.map((c) => new THREE.Color(c));
    const col = new THREE.Color(), roofCol = new THREE.Color();
    const ROOF_MIX = new THREE.Color('#8a7a68');
    const WALL_W = 4.2, FLOOR_H = 3.3;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i]; // [cx, cz, w, d, rot, height, colorIndex]
      const cx = b[0], cz = b[1], w = b[2], d = b[3], rot = b[4], h = b[5];
      const c = Math.cos(rot), s = Math.sin(rot);
      col.copy(palette[b[6] % palette.length]);
      col.multiplyScalar(0.92 + (((i * 2654435761) >>> 0) % 1000) / 5000);
      roofCol.copy(col).multiplyScalar(0.7).lerp(ROOF_MIX, 0.4);
      const hw = w / 2, hd = d / 2;
      const loc = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
      const pts = loc.map(([u, vv]) => [cx + u * c - vv * s, cz + u * s + vv * c]);
      const uo = ((i * 37) % 100) / 100;
      for (let k = 0; k < 4; k++) {
        const a = pts[k], b2 = pts[(k + 1) % 4];
        const len = Math.hypot(b2[0] - a[0], b2[1] - a[1]);
        if (len < 0.05) continue;
        let nx = (a[0] + b2[0]) / 2 - cx, nz = (a[1] + b2[1]) / 2 - cz;
        const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        const repU = len / WALL_W, repV = h / FLOOR_H;
        wPos.push(
          a[0], 0, a[1], b2[0], 0, b2[1], b2[0], h, b2[1],
          a[0], 0, a[1], b2[0], h, b2[1], a[0], h, a[1],
        );
        for (let q = 0; q < 6; q++) { wNor.push(nx, 0, nz); wCol.push(col.r, col.g, col.b); }
        wUV.push(
          uo, 0, uo + repU, 0, uo + repU, repV,
          uo, 0, uo + repU, repV, uo, repV,
        );
      }
      const top = pts.map(([x, z]) => [x, h, z]);
      rPos.push(
        top[0][0], top[0][1], top[0][2], top[1][0], top[1][1], top[1][2], top[2][0], top[2][1], top[2][2],
        top[0][0], top[0][1], top[0][2], top[2][0], top[2][1], top[2][2], top[3][0], top[3][1], top[3][2],
      );
      for (let q = 0; q < 6; q++) { rNor.push(0, 1, 0); rCol.push(roofCol.r, roofCol.g, roofCol.b); }
    }
    {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(wNor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(wUV, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
      const mat = new THREE.MeshLambertMaterial({ map: facade, vertexColors: true, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(rNor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(rCol, 3));
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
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
