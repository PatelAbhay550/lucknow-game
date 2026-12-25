// City props: procedural 3D models for trees, street lamps, vehicles, people and cows.
// Everything is built in code from simple shapes and drawn with instancing.
import * as THREE from 'three';

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

// ---------- Geometry helpers ----------
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
const cy = (rt, rb, h, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, h / 2, 0);
const sph = (r, seg = 8) => new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2));
const ico = (r) => new THREE.IcosahedronGeometry(r, 0);
const oct = (r) => new THREE.OctahedronGeometry(r, 0);
const wheelGeo = (r, w) => new THREE.CylinderGeometry(r, r, w, 12).rotateX(Math.PI / 2);
function P(geo, color, x = 0, y = 0, z = 0, rot) { return { geo, color, pos: [x, y, z], rot }; }

// Merge parts into one vertex-coloured geometry (one draw call per model type).
function mergeParts(parts) {
  const pos = [], nor = [], col = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const c = new THREE.Color();
  const one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.rot) { e.set(p.rot[0], p.rot[1], p.rot[2]); } else { e.set(0, 0, 0); }
    q.setFromEuler(e);
    pv.set(p.pos[0], p.pos[1], p.pos[2]);
    m.compose(pv, q, p.scale ? new THREE.Vector3(p.scale[0], p.scale[1], p.scale[2]) : one);
    g.applyMatrix4(m);
    const Pa = g.attributes.position.array, Na = g.attributes.normal.array;
    c.set(p.color);
    for (let i = 0; i < Pa.length; i += 3) {
      pos.push(Pa[i], Pa[i + 1], Pa[i + 2]);
      nor.push(Na[i], Na[i + 1], Na[i + 2]);
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
    p.geo.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

// ---------- Model definitions ----------
function treeTrunkGeo() {
  return mergeParts([
    P(cy(0.20, 0.38, 3.8, 6), '#6b4a2f'),
    P(bx(0.22, 1.7, 0.22), '#6b4a2f', 0.45, 3.2, 0, [0, 0, -0.55]),
    P(bx(0.22, 1.5, 0.22), '#6b4a2f', -0.4, 3.4, 0.15, [0, 0, 0.5]),
  ]);
}
function treeCanopyGeo() {
  return mergeParts([
    P(ico(2.6), '#ffffff', 0, 5.3, 0),
    P(oct(2.2), '#ffffff', 1.6, 4.3, 0.6, [0.2, 0.5, 0]),
    P(oct(2.1), '#ffffff', -1.5, 4.4, -0.5, [0.4, 0.9, 0.1]),
    P(oct(1.6), '#ffffff', 0.2, 6.8, -0.2, [0.1, 0.3, 0.2]),
  ]);
}
function palmGeo() {
  const parts = [
    P(cy(0.18, 0.28, 2.2, 6), '#7c5c3a'),
    P(cy(0.15, 0.19, 2.0, 6), '#7c5c3a', 0.1, 2.05, 0, [0, 0, -0.06]),
    P(cy(0.13, 0.16, 1.9, 6), '#7c5c3a', 0.3, 3.95, 0.1, [0, 0, -0.13]),
  ];
  const tx = 0.48, ty = 5.65, tz = 0.2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(P(bx(3.0, 0.07, 0.52), i % 2 ? '#4c8f45' : '#3f7a3a', tx + Math.cos(a) * 1.25, ty - 0.3, tz + Math.sin(a) * 1.25, [0, -a, -0.32]));
    parts.push(P(bx(2.0, 0.06, 0.4), i % 2 ? '#3f7a3a' : '#4c8f45', tx + Math.cos(a + 0.4) * 0.8, ty - 0.05, tz + Math.sin(a + 0.4) * 0.8, [0, -(a + 0.4), -0.7]));
  }
  parts.push(P(sph(0.32, 6), '#6b4a2f', tx, ty + 0.05, tz));
  return mergeParts(parts);
}
function lampGeo() {
  const D = '#363c42';
  return mergeParts([
    P(cy(0.16, 0.22, 0.5, 6), D),
    P(cy(0.085, 0.14, 7.3, 6), D),
    P(bx(1.85, 0.10, 0.10), D, 0.85, 7.3, 0),
    P(bx(0.70, 0.15, 0.32), '#ffe9a8', 1.62, 7.36, 0),
  ]);
}
function carGeo() {
  const W = '#ffffff', G = '#2a3740', D = '#1b1b1b';
  return mergeParts([
    P(bx(4.25, 0.30, 1.80), W, 0, 0.30, 0),
    P(bx(4.0, 0.50, 1.78), W, 0, 0.58, 0),
    P(bx(2.2, 0.58, 1.62), G, -0.15, 1.06, 0),
    P(bx(1.85, 0.10, 1.66), W, -0.2, 1.62, 0),
    P(wheelGeo(0.33, 0.22), D, 1.32, 0.33, 0.86),
    P(wheelGeo(0.33, 0.22), D, 1.32, 0.33, -0.86),
    P(wheelGeo(0.33, 0.22), D, -1.32, 0.33, 0.86),
    P(wheelGeo(0.33, 0.22), D, -1.32, 0.33, -0.86),
    P(bx(0.08, 0.16, 0.36), '#fff1c0', 2.10, 0.70, 0.55),
    P(bx(0.08, 0.16, 0.36), '#fff1c0', 2.10, 0.70, -0.55),
    P(bx(0.08, 0.14, 0.34), '#b8342a', -2.10, 0.72, 0.55),
    P(bx(0.08, 0.14, 0.34), '#b8342a', -2.10, 0.72, -0.55),
  ]);
}
function autoGeo() {
  const GREEN = '#2c8b57', GREEN_D = '#1e6a43', YELLOW = '#f1c232', YELLOW_D = '#d5a41d';
  const GLASS = '#22343d', SEAT = '#5b3b26', D = '#1b1b1b';
  return mergeParts([
    P(bx(2.7, 0.30, 1.28), GREEN_D, 0, 0.38, 0),
    P(bx(2.5, 0.44, 1.34), GREEN, -0.08, 0.66, 0),
    P(bx(0.12, 0.95, 1.34), GREEN_D, -1.2, 0.70, 0),
    P(bx(1.95, 0.13, 1.44), YELLOW, -0.45, 2.02, 0),
    P(bx(0.9, 0.11, 1.40), YELLOW, 0.42, 2.0, 0),
    P(bx(0.58, 0.92, 1.16), GREEN, 0.9, 0.72, 0),
    P(bx(0.36, 0.62, 1.02), YELLOW_D, 1.24, 0.68, 0),
    P(bx(0.07, 0.80, 1.10), GLASS, 0.68, 1.40, 0, [0, 0, -0.26]),
    P(bx(0.15, 0.55, 1.12), SEAT, -0.94, 0.86, 0),
    P(bx(0.6, 0.14, 1.12), SEAT, -0.62, 0.92, 0),
    P(wheelGeo(0.33, 0.2), D, 1.05, 0.33, 0),
    P(wheelGeo(0.33, 0.22), D, -0.86, 0.33, 0.62),
    P(wheelGeo(0.33, 0.22), D, -0.86, 0.33, -0.62),
    P(sph(0.13, 8), '#fff3c4', 1.43, 1.2, 0),
    P(bx(0.12, 0.16, 1.16), '#2a2a2a', 1.44, 0.48, 0),
    P(bx(0.06, 0.18, 0.26), '#b83b2e', -1.28, 0.92, 0.44),
    P(bx(0.06, 0.18, 0.26), '#b83b2e', -1.28, 0.92, -0.44),
  ]);
}
function busGeo() {
  const W = '#ece7db', BLUE = '#2d6fa8', GLASS = '#25313a', D = '#1b1b1b';
  return mergeParts([
    P(bx(10.2, 2.45, 2.5), W, 0, 0.55, 0),
    P(bx(10.24, 0.95, 2.54), BLUE, 0, 0.55, 0),
    P(bx(9.0, 0.85, 2.54), GLASS, -0.2, 1.85, 0),
    P(bx(0.08, 1.0, 2.2), GLASS, 5.12, 1.75, 0),
    P(bx(0.1, 0.34, 1.5), '#f1c232', 5.12, 2.72, 0),
    P(bx(10.1, 0.14, 2.4), '#d8d2c4', 0, 3.0, 0),
    P(wheelGeo(0.48, 0.3), D, 3.5, 0.48, 1.12),
    P(wheelGeo(0.48, 0.3), D, 3.5, 0.48, -1.12),
    P(wheelGeo(0.48, 0.3), D, -3.5, 0.48, 1.12),
    P(wheelGeo(0.48, 0.3), D, -3.5, 0.48, -1.12),
    P(bx(0.08, 0.22, 0.4), '#fff1c0', 5.12, 0.95, 0.8),
    P(bx(0.08, 0.22, 0.4), '#fff1c0', 5.12, 0.95, -0.8),
  ]);
}
function personGeo() {
  const SHIRT = '#ffffff', LEG = '#343943', SKIN = '#c9926a', HAIR = '#201a15';
  return mergeParts([
    P(bx(0.17, 0.80, 0.20), LEG, 0, 0, 0.12),
    P(bx(0.17, 0.80, 0.20), LEG, 0, 0, -0.12),
    P(bx(0.32, 0.62, 0.46), SHIRT, 0, 0.78, 0),
    P(bx(0.13, 0.54, 0.15), SHIRT, 0, 0.84, 0.30),
    P(bx(0.13, 0.54, 0.15), SHIRT, 0, 0.84, -0.30),
    P(sph(0.17, 8), SKIN, 0, 1.55, 0),
    P(new THREE.SphereGeometry(0.18, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), HAIR, 0, 1.55, 0),
  ]);
}
function cowGeo() {
  const W = '#ffffff', DK = '#3a3229', HORN = '#e2d6b8', PINK = '#d9a08e';
  return mergeParts([
    P(bx(1.9, 0.92, 0.72), W, 0, 0.86, 0),
    P(sph(0.32, 8), W, 0.45, 1.72, 0),
    P(bx(0.52, 0.48, 0.42), W, 1.05, 1.12, 0),
    P(bx(0.26, 0.24, 0.30), PINK, 1.36, 1.08, 0),
    P(bx(0.10, 0.34, 0.12), W, 1.0, 1.58, 0.25),
    P(bx(0.10, 0.34, 0.12), W, 1.0, 1.58, -0.25),
    P(new THREE.ConeGeometry(0.055, 0.32, 5), HORN, 1.1, 1.76, 0.14, [0, 0, -0.25]),
    P(new THREE.ConeGeometry(0.055, 0.32, 5), HORN, 1.1, 1.76, -0.14, [0, 0, -0.25]),
    P(bx(0.18, 0.86, 0.18), W, 0.72, 0, 0.26),
    P(bx(0.18, 0.86, 0.18), W, 0.72, 0, -0.26),
    P(bx(0.18, 0.86, 0.18), W, -0.72, 0, 0.26),
    P(bx(0.18, 0.86, 0.18), W, -0.72, 0, -0.26),
    P(bx(0.08, 0.75, 0.08), DK, -0.95, 0.72, 0, [0, 0, 0.25]),
  ]);
}

// ---------- Colours ----------
const CAR_COLORS = ['#e8e4dc', '#d8d8d8', '#c0392b', '#2e5f9e', '#c9b28a', '#4b6b52', '#8c8f96', '#e0b23c', '#7a3b2e', '#f2f2f2'];
const SHIRTS = ['#e5573f', '#3f7fc1', '#e0a12e', '#4e9e6a', '#e9e2cf', '#9b59b6', '#e07a9a', '#2fa3a3', '#c94f7c'];
const FOLIAGE = ['#4e8a3c', '#3f7a34', '#5b9440', '#4a7f46', '#6a9a3e', '#3d6e35'];
const COWS = ['#ece5d8', '#f2ede2', '#c9b596', '#8a6a4e', '#d9cbb4'];

// ---------- Placement helpers ----------
function shuffle(list, rand) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

// Walk the road network with one slot every (total length / target), so the
// placements spread evenly over the whole city instead of a few roads.
function roadWalk(roads, classes, target, rand, cb) {
  let total = 0;
  const list = [];
  for (const r of roads) {
    if (!classes.includes(r.c)) continue;
    let len = 0;
    for (let i = 2; i < r.p.length; i += 2) len += Math.hypot(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1]);
    if (len < 1) continue;
    list.push(r); total += len;
  }
  if (!list.length || total < 1) return;
  const spacing = total / Math.max(1, target);
  for (const r of list) {
    let next = rand() * spacing;
    let acc = 0;
    let k = 0;
    for (let i = 2; i < r.p.length; i += 2) {
      const ax = r.p[i - 2], az = r.p[i - 1], bx2 = r.p[i], bz2 = r.p[i + 1];
      const dx = bx2 - ax, dz = bz2 - az, len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      while (next <= acc + len) {
        const t = next - acc;
        const ux = dx / len, uz = dz / len;
        cb({ x: ax + ux * t, z: az + uz * t, ux, uz, hw: (r.hwFor || 6) / 2, cls: r.c, side: (k % 2) ? 1 : -1 });
        k++;
        next += spacing * (0.7 + rand() * 0.6);
      }
      acc += len;
    }
  }
}

function randomRoadPoint(roads, rand) {
  for (let tries = 0; tries < 40; tries++) {
    const r = roads[Math.floor(rand() * roads.length)];
    if (!r || r.p.length < 6) continue;
    const segs = r.p.length / 2 - 1;
    const si = Math.floor(rand() * segs);
    const ax = r.p[si * 2], az = r.p[si * 2 + 1], bx2 = r.p[si * 2 + 2], bz2 = r.p[si * 2 + 3];
    const len = Math.hypot(bx2 - ax, bz2 - az);
    if (len < 12) continue;
    const t = 0.2 + rand() * 0.6;
    return { x: ax + (bx2 - ax) * t, z: az + (bz2 - az) * t, ux: (bx2 - ax) / len, uz: (bz2 - az) / len, hw: (r.width || 6) / 2 };
  }
  return null;
}

function makeInstanced(group, geo, recs, mat, colorOf = null, cull = false) {
  if (!recs.length) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, recs.length);
  mesh.frustumCulled = cull;
  const d = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < recs.length; i++) {
    const r = recs[i];
    d.position.set(r.x, r.y || 0, r.z);
    d.rotation.set(0, r.ry || 0, 0);
    const s = r.s || 1;
    d.scale.set(r.sx || s, r.sy || s, r.sz || s);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
    if (colorOf) { col.set(colorOf(r, i)); mesh.setColorAt(i, col); }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  group.add(mesh);
  return mesh;
}

// One InstancedMesh per map cell, so the camera only draws props that are in view.
function makeChunked(group, geo, recs, matOpts, colorOf = null, cell = 600) {
  if (!recs.length) return;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, ...matOpts });
  const buckets = new Map();
  for (const r of recs) {
    const k = Math.floor(r.x / cell) + ',' + Math.floor(r.z / cell);
    let a = buckets.get(k); if (!a) buckets.set(k, (a = [])); a.push(r);
  }
  for (const list of buckets.values()) {
    const mesh = makeInstanced(group, geo, list, mat, colorOf, true);
    if (mesh) mesh.computeBoundingSphere();
  }
}

// ---------- Main builder ----------
export function buildProps(data, world, scene, landmarks) {
  const group = new THREE.Group();
  group.name = 'props';
  scene.add(group);
  const rand = makeRng(0x1c0ffee);
  const widths = data.widths;

  const nearLandmark = (x, z, r) => {
    for (let i = 0; i < landmarks.length; i++) {
      const l = landmarks[i];
      if (Math.hypot(x - l.x, z - l.z) < r) return true;
    }
    return false;
  };

  // Road list copies with the width attached (for placement).
  const roadInfo = (r) => ({ ...r, hwFor: widths[r.c] || 6, width: widths[r.c] || 6 });

  // ---- 1. Trees in parks and along roads ----
  const trunkRecs = [], canopyRecs = [], palmRecs = [];
  const addTree = (x, z, s) => {
    const ry = rand() * Math.PI * 2;
    if (rand() < 0.16) {
      palmRecs.push({ x, z, ry, s: s * 0.95 });
    } else {
      trunkRecs.push({ x, z, ry, s });
      canopyRecs.push({ x, z, ry, s, c: Math.floor(rand() * FOLIAGE.length), b: 0.88 + rand() * 0.25 });
    }
  };

  let greenTrees = 0;
  for (const poly of shuffle(data.green, rand)) {
    if (greenTrees >= 3200) break;
    const area = ringArea(poly);
    const n = Math.min(130, Math.floor(area / 260));
    if (n < 1) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < poly.length; i += 2) {
      if (poly[i] < x0) x0 = poly[i];
      if (poly[i] > x1) x1 = poly[i];
      if (poly[i + 1] < z0) z0 = poly[i + 1];
      if (poly[i + 1] > z1) z1 = poly[i + 1];
    }
    let placed = 0;
    for (let tries = 0; tries < n * 12 && placed < n && greenTrees < 3200; tries++) {
      const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0);
      if (!pointInRing(x, z, poly)) continue;
      if (nearLandmark(x, z, 55)) continue;
      if (world.collide(x, z, 1.6).hit) continue;
      const rd = world.nearestRoad(x, z);
      if (rd && rd.dist < 1.2) continue;
      addTree(x, z, 0.8 + rand() * 0.55);
      placed++; greenTrees++;
    }
  }

  let streetTrees = 0;
  const treeRoads = shuffle(data.roads.filter((r) => ['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street'].includes(r.c)).map(roadInfo), rand);
  roadWalk(treeRoads, ['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street'], 9500, rand, (p) => {
    if (streetTrees >= 9000) return;
    if (rand() < 0.12) return;
    const off = p.hw + 2.15;
    const nx = -p.uz * p.side, nz = p.ux * p.side;
    const x = p.x + nx * off, z = p.z + nz * off;
    if (world.collide(x, z, 1.1).hit) return;
    if (nearLandmark(x, z, 55)) return;
    const rd = world.nearestRoad(x, z);
    if (rd && rd.dist < 1.5) return;
    addTree(x, z, 0.82 + rand() * 0.4);
    streetTrees++;
  });

  // ---- 2. Street lamps ----
  const lampRecs = [];
  const lampRoads = shuffle(data.roads.filter((r) => ['trunk', 'primary', 'secondary', 'tertiary'].includes(r.c)).map(roadInfo), rand);
  roadWalk(lampRoads, ['trunk', 'primary', 'secondary', 'tertiary'], 2600, rand, (p) => {
    if (lampRecs.length >= 2500) return;
    const off = p.hw + 0.9;
    const nx = -p.uz * p.side, nz = p.ux * p.side;
    const x = p.x + nx * off, z = p.z + nz * off;
    if (world.collide(x, z, 0.5).hit) return;
    if (nearLandmark(x, z, 40)) return;
    const ry = Math.atan2(nz, -nx); // arm points back toward the road
    lampRecs.push({ x, z, ry });
  });

  // ---- 3. Parked cars, autos and buses ----
  // Walk the shuffled road network so every street gets some vehicles, not just a few roads.
  const carRecs = [], autoRecs = [], busRecs = [];
  const placedVehicles = [];
  const tooCloseToVehicle = (x, z, d) => {
    for (const v of placedVehicles) if (Math.hypot(v[0] - x, v[1] - z) < d) return true;
    return false;
  };
  const pickRoads = (classes) => shuffle(data.roads.filter((r) => classes.includes(r.c)).map(roadInfo), rand);
  const putVehicle = (p, recs, cap, off, rad, gap, y, factory, prob) => {
    if (recs.length >= cap || rand() > prob) return;
    const nx = -p.uz * p.side, nz = p.ux * p.side;
    const x = p.x + nx * off, z = p.z + nz * off;
    if (world.collide(x, z, rad).hit || nearLandmark(x, z, 32) || tooCloseToVehicle(x, z, gap)) return;
    const h = Math.atan2(p.uz, p.ux) + (p.side > 0 ? 0 : Math.PI);
    recs.push(factory(x, z, -h, y));
    placedVehicles.push([x, z]);
  };
  const carRoads = pickRoads(['trunk', 'primary', 'secondary', 'tertiary', 'residential']);
  roadWalk(carRoads, ['trunk', 'primary', 'secondary', 'tertiary', 'residential'], 4200, rand, (p) => {
    putVehicle(p, carRecs, 3600, p.hw + 1.25, 2.0, 7, 0.16, (x, z, ry, y) => ({ x, z, ry, y, c: Math.floor(rand() * CAR_COLORS.length) }), 1);
  });
  const autoRoads = pickRoads(['secondary', 'tertiary', 'residential', 'unclassified']);
  roadWalk(autoRoads, ['secondary', 'tertiary', 'residential', 'unclassified'], 950, rand, (p) => {
    putVehicle(p, autoRecs, 850, p.hw + 1.5, 1.8, 6, 0.16, (x, z, ry, y) => ({ x, z, ry, y }), 1);
  });
  const busRoads = pickRoads(['trunk', 'primary']);
  roadWalk(busRoads, ['trunk', 'primary'], 44, rand, (p) => {
    putVehicle(p, busRecs, 40, p.hw + 1.8, 3.4, 16, 0.2, (x, z, ry, y) => ({ x, z, ry, y }), 1);
  });

  // ---- 4. Cows on the road side ----
  const cowRecs = [];
  const cowRoads = pickRoads(['secondary', 'tertiary', 'residential', 'unclassified']);
  roadWalk(cowRoads, ['secondary', 'tertiary', 'residential', 'unclassified'], 170, rand, (p) => {
    if (cowRecs.length >= 150) return;
    const off = Math.max(0.8, p.hw - 0.4);
    const nx = -p.uz * p.side, nz = p.ux * p.side;
    const x = p.x + nx * off, z = p.z + nz * off;
    if (nearLandmark(x, z, 28) || tooCloseToVehicle(x, z, 5)) return;
    cowRecs.push({ x, z, ry: rand() * Math.PI * 2, y: 0.1, s: 0.85 + rand() * 0.3, c: Math.floor(rand() * COWS.length) });
  });

  // ---- 5. People near landmarks and on the streets ----
  const personRecs = [];
  const SH = (s) => SHIRTS[s % SHIRTS.length];
  for (const l of landmarks) {
    const count = 7;
    for (let k = 0, tries = 0; k < count && tries < 60; tries++) {
      const a = rand() * Math.PI * 2, r = 18 + rand() * 38;
      const x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r;
      if (world.collide(x, z, 0.5).hit) continue;
      personRecs.push({ x, z, ry: rand() * Math.PI * 2, y: 0.05, s: 0.93 + rand() * 0.14, c: Math.floor(rand() * SHIRTS.length) });
      k++;
    }
  }
  const peopleRoads = pickRoads(['secondary', 'tertiary', 'residential', 'unclassified']);
  roadWalk(peopleRoads, ['secondary', 'tertiary', 'residential', 'unclassified'], 230, rand, (p) => {
    if (personRecs.length >= 380) return;
    const off = p.hw + 0.95;
    const nx = -p.uz * p.side, nz = p.ux * p.side;
    const x = p.x + nx * off, z = p.z + nz * off;
    if (world.collide(x, z, 0.4).hit || nearLandmark(x, z, 30)) return;
    personRecs.push({ x, z, ry: rand() * Math.PI * 2, y: 0.05, s: 0.93 + rand() * 0.14, c: Math.floor(rand() * SHIRTS.length) });
  });

  // ---- 6. Build the instanced meshes (chunked for view culling) ----
  makeChunked(group, treeTrunkGeo(), trunkRecs, { flatShading: true });
  makeChunked(group, treeCanopyGeo(), canopyRecs, { flatShading: true }, (r) => {
    const c = new THREE.Color(FOLIAGE[r.c]);
    return c.multiplyScalar(r.b);
  });
  makeChunked(group, palmGeo(), palmRecs, { flatShading: true });
  makeChunked(group, lampGeo(), lampRecs, { flatShading: true });
  makeChunked(group, carGeo(), carRecs, {}, (r) => CAR_COLORS[r.c]);
  makeChunked(group, autoGeo(), autoRecs, {}, null);
  makeChunked(group, busGeo(), busRecs, {}, null);
  makeChunked(group, personGeo(), personRecs, {}, (r) => SH(r.c));
  makeChunked(group, cowGeo(), cowRecs, {}, (r) => COWS[r.c]);

  return { group, counts: { trees: trunkRecs.length + palmRecs.length, palms: palmRecs.length, lamps: lampRecs.length, cars: carRecs.length, autos: autoRecs.length, buses: busRecs.length, cows: cowRecs.length, people: personRecs.length } };
}
