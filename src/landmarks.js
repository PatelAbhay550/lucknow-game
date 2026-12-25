// Procedural 3D models for Lucknow landmarks. Simple shapes, original work for this game.
import * as THREE from 'three';

const matCache = new Map();
function lam(color) {
  let m = matCache.get(color);
  if (!m) { m = new THREE.MeshLambertMaterial({ color }); matCache.set(color, m); }
  return m;
}
function box(g, color, w, h, d, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color));
  m.position.set(x, y + h / 2, z); m.rotation.y = ry; g.add(m); return m;
}
function cyl(g, color, rt, rb, h, x, y, z, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), lam(color));
  m.position.set(x, y + h / 2, z); g.add(m); return m;
}
function dome(g, color, r, x, y, z, sy = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), lam(color));
  m.position.set(x, y, z); m.scale.y = sy; g.add(m); return m;
}
function ring(g, color, rIn, rOut, thickness, x, y, z) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rOut, rOut, thickness, 20), lam(color));
  m.position.set(x, y + thickness / 2, z); g.add(m);
  if (rIn < rOut) {
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(rIn, rIn, thickness + 0.05, 20), lam('#ffffff'));
    // not used as hollow; keep solid ring look simple
    inner.visible = false; g.add(inner);
  }
  return m;
}

const SAND = '#c98f5a', SAND_D = '#b47c4b', CREAM = '#e9dcc2', WHITE = '#f1ece1', GOLD = '#d7a53c', GOLD_D = '#b7862b';
const RED = '#b3573d', BRICK = '#a8775a', DARK = '#3a2b1f', RUIN = '#b39c80', SLATE = '#5f6d74', GREEN = '#2f5136';

const BUILDERS = {
  gate(g) {
    box(g, SAND_D, 22, 2.2, 13, 0, 0, 0);
    box(g, SAND, 19, 14.5, 8.5, 0, 2.2, 0);
    box(g, SAND_D, 20.5, 1.3, 9.8, 0, 16.7, 0);
    // side towers
    for (const sx of [-1, 1]) {
      cyl(g, SAND_D, 2.1, 2.5, 12, sx * 9.6, 2.2, 3.6);
      cyl(g, SAND_D, 2.1, 2.5, 12, sx * 9.6, 2.2, -3.6);
      dome(g, SAND, 2.0, sx * 9.6, 14.2, 3.6);
      dome(g, SAND, 2.0, sx * 9.6, 14.2, -3.6);
    }
    // central arch (front and back)
    box(g, DARK, 6.2, 9.4, 0.6, 0, 2.4, 4.3);
    box(g, DARK, 6.2, 9.4, 0.6, 0, 2.4, -4.3);
    box(g, DARK, 4.0, 1.6, 0.6, 0, 11.8, 4.3);
    // little niches
    for (const sx of [-1, 1]) {
      box(g, SAND_D, 2.2, 4.2, 0.5, sx * 5.6, 4.6, 4.3);
      box(g, SAND_D, 2.2, 4.2, 0.5, sx * 5.6, 4.6, -4.3);
    }
    cyl(g, SAND_D, 3.0, 3.2, 1.6, 0, 17.9, 0);
    dome(g, SAND_D, 3.1, 0, 19.5, 0);
    return 23;
  },
  imambara(g) {
    box(g, SAND_D, 66, 2.4, 44, 0, 0, 0);
    box(g, CREAM, 52, 13.5, 28, 0, 2.4, 0);
    box(g, CREAM, 30, 3.5, 22, 0, 15.9, 0);
    // big central dome
    cyl(g, CREAM, 7.6, 8.0, 3.2, 0, 19.4, 0);
    dome(g, WHITE, 8.8, 0, 22.6, 0, 1.05);
    cyl(g, GOLD, 0.35, 0.5, 2.2, 0, 31.6, 0);
    // side domes
    for (const sx of [-1, 1]) {
      cyl(g, CREAM, 3.6, 3.8, 2.2, sx * 18, 15.9, 0);
      dome(g, WHITE, 4.3, sx * 18, 18.1, 0);
      // corner turrets
      for (const sz of [-1, 1]) {
        cyl(g, CREAM, 1.3, 1.7, 15, sx * 24.5, 2.4, sz * 12.5);
        dome(g, WHITE, 1.8, sx * 24.5, 17.4, sz * 12.5);
      }
    }
    // front arches
    for (let i = -3; i <= 3; i++) box(g, DARK, 3.6, 5.6, 0.5, i * 7, 4.6, 14.2);
    // steps
    box(g, SAND_D, 22, 1.2, 6, 0, 0, 24);
    return 35;
  },
  imambara_small(g) {
    box(g, CREAM, 42, 4, 32, 0, 0, 0);
    box(g, WHITE, 32, 9.5, 19, 0, 4, 0);
    box(g, WHITE, 20, 2.2, 14, 0, 13.5, 0);
    cyl(g, CREAM, 6.2, 6.6, 2.4, 0, 15.7, 0);
    dome(g, GOLD, 7.0, 0, 18.1, 0, 1.08);
    cyl(g, GOLD_D, 0.3, 0.45, 2.4, 0, 25.7, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(g, WHITE, 1.0, 1.25, 13, sx * 15.5, 4, sz * 9.5);
        cyl(g, GOLD, 1.35, 1.35, 1.2, sx * 15.5, 17, sz * 9.5);
        dome(g, GOLD, 1.5, sx * 15.5, 18.2, sz * 9.5);
      }
      box(g, DARK, 2.8, 4.8, 0.5, sx * 8.5, 4.6, 9.6);
      box(g, DARK, 2.4, 3.6, 0.5, sx * 16.5, 4.6, 9.6);
    }
    box(g, DARK, 4, 6, 0.5, 0, 4.6, 9.6);
    box(g, SAND_D, 18, 1.2, 5, 0, 0, 18);
    return 28;
  },
  clocktower(g) {
    box(g, BRICK, 11.5, 5.5, 11.5, 0, 0, 0);
    box(g, CREAM, 12.3, 0.7, 12.3, 0, 5.5, 0);
    box(g, BRICK, 6.8, 38, 6.8, 0, 6.2, 0);
    for (const y of [15, 26, 36.5]) box(g, CREAM, 7.6, 0.9, 7.6, 0, y, 0);
    // clock faces on 4 sides
    for (const [dx, dz] of [[0, 3.45], [0, -3.45]]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.35, 20), lam('#f6f0df'));
      c.rotation.x = Math.PI / 2; c.position.set(0, 32.5, dz); g.add(c);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.25, 20), lam(DARK));
      rim.rotation.x = Math.PI / 2; rim.position.set(0, 32.5, dz * 0.98); g.add(rim);
      box(g, DARK, 0.25, 1.6, 0.2, 0, 32.5, dz * 1.06);
      box(g, DARK, 1.1, 0.22, 0.2, 0.5, 32.5, dz * 1.06);
    }
    for (const [dx, dz] of [[3.45, 0], [-3.45, 0]]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.35, 20), lam('#f6f0df'));
      c.rotation.z = Math.PI / 2; c.position.set(dx, 32.5, 0); g.add(c);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.25, 20), lam(DARK));
      rim.rotation.z = Math.PI / 2; rim.position.set(dx * 0.98, 32.5, 0); g.add(rim);
      box(g, DARK, 0.2, 1.6, 0.25, dx * 1.08, 32.5, 0);
      box(g, DARK, 0.2, 0.22, 1.1, dx * 1.08, 32.5, 0.5);
    }
    // top pavilion
    box(g, CREAM, 8.8, 2.0, 8.8, 0, 44.2, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, BRICK, 0.42, 0.42, 3.2, sx * 3.8, 46.2, sz * 3.8, 8);
    box(g, BRICK, 9.4, 0.8, 9.4, 0, 49.4, 0);
    cyl(g, CREAM, 2.2, 2.5, 1.2, 0, 50.2, 0);
    dome(g, GOLD, 2.6, 0, 51.4, 0);
    cyl(g, GOLD_D, 0.16, 0.22, 2.2, 0, 54, 0);
    return 57;
  },
  station(g) {
    const C = '#e6cdb0';
    box(g, C, 60, 12, 18, 0, 0, 0);
    box(g, C, 17, 16, 21, 0, 0, 0);
    cyl(g, C, 5.6, 5.8, 2.6, 0, 16, 0);
    dome(g, WHITE, 6.4, 0, 18.6, 0);
    cyl(g, GOLD, 0.25, 0.35, 1.8, 0, 25, 0);
    for (const sx of [-1, 1]) {
      cyl(g, C, 3.6, 3.8, 2.0, sx * 20, 12, 0);
      dome(g, '#c9c2b2', 4.0, sx * 20, 14, 0);
      for (const sz of [-1, 1]) {
        cyl(g, C, 1.1, 1.4, 21, sx * 30, 0, sz * 8.5);
        dome(g, '#c9c2b2', 1.5, sx * 30, 21, sz * 8.5);
        cyl(g, GOLD_D, 0.1, 0.14, 2.2, sx * 30, 22.5, sz * 8.5);
      }
    }
    for (let i = -2; i <= 2; i++) {
      box(g, DARK, 3.2, 6.2, 0.5, i * 5.5, 2.4, 10.6);
    }
    box(g, C, 34, 0.9, 5.5, 0, 8.8, 12.2);
    for (let i = -3; i <= 3; i++) cyl(g, C, 0.38, 0.38, 8.8, i * 5, 0, 14.2, 8);
    return 31;
  },
  ganj(g) {
    const C = '#e2cba4';
    for (const sx of [-1, 1]) {
      box(g, C, 2.8, 12, 2.8, sx * 7.4, 0, 0);
      box(g, SAND_D, 3.6, 1.2, 3.6, sx * 7.4, 0, 0);
      dome(g, GOLD, 1.7, sx * 7.4, 13.4, 0);
    }
    box(g, C, 18, 2.4, 3.2, 0, 11.6, 0);
    box(g, SAND_D, 19.2, 0.9, 3.8, 0, 14, 0);
    box(g, GREEN, 12, 2.4, 0.5, 0, 11.6, 1.9);
    box(g, GOLD, 13, 0.35, 0.6, 0, 14, 1.9);
    box(g, GOLD, 13, 0.35, 0.6, 0, 11.3, 1.9);
    cyl(g, C, 1.8, 2.0, 1.2, 0, 14.9, 0);
    dome(g, GOLD, 2.2, 0, 16.1, 0);
    return 19;
  },
  memorial(g) {
    const R = '#b5583f';
    box(g, R, 92, 3, 42, 0, 0, 0);
    box(g, WHITE, 72, 2, 30, 0, 3, 0);
    box(g, WHITE, 24, 10, 17, 0, 5, 0);
    cyl(g, WHITE, 7.2, 7.6, 2.6, 0, 15, 0);
    dome(g, WHITE, 7.8, 0, 17.6, 0);
    cyl(g, GOLD, 0.3, 0.4, 2.2, 0, 25.4, 0);
    // colonnades
    for (let i = -4; i <= 4; i++) {
      if (Math.abs(i) < 2) continue;
      for (const sz of [-1, 1]) {
        cyl(g, WHITE, 0.75, 0.9, 9, i * 7.6, 5, sz * 12.2, 10);
        dome(g, WHITE, 0.95, i * 7.6, 14, sz * 12.2, 0.7);
      }
    }
    for (const sz of [-1, 1]) box(g, WHITE, 62, 1.3, 2.2, 0, 14, sz * 12.2);
    box(g, WHITE, 24, 1.6, 9, 0, 0, 25.5);
    for (const sx of [-1, 1]) {
      box(g, R, 8, 5, 26, sx * 40, 3, 0);
    }
    return 29;
  },
  residency(g) {
    const C = RUIN;
    // broken compound walls
    const wallRuns = [
      [-24, 20, 8, 5.2], [-13, 20, 7, 3.8], [1, 20, 9, 6.0], [13, 20, 6, 3.4], [22, 20, 7, 5.0],
      [-20, -20, 9, 4.6], [-6, -20, 8, 6.2], [8, -20, 7, 3.6], [20, -20, 8, 5.2],
      [-28, -14, 8, 4.2], [-28, -2, 9, 5.6], [-28, 11, 8, 3.8],
      [28, -13, 8, 5.4], [28, -1, 7, 3.6], [28, 12, 9, 5.8],
    ];
    for (const [x, z, len, h] of wallRuns) {
      const alongX = Math.abs(z) === 20;
      box(g, C, alongX ? len : 1.6, h, alongX ? 1.6 : len, x, 0, z);
    }
    // main ruined building + tower
    box(g, C, 28, 9, 14, 2, 0, -4);
    box(g, '#92735a', 9, 15, 9, -11, 0, -7);
    box(g, '#92735a', 4.5, 18, 4.5, -11, 15, -7);
    box(g, '#92735a', 5.4, 1.2, 5.4, -11, 33, -7);
    box(g, C, 12, 6, 9, 13, 0, -2);
    for (let i = 0; i < 5; i++) box(g, DARK, 2.6, 5.2, 0.5, -8 + i * 5, 1.5, 3.2);
    box(g, C, 6, 3, 5, 22, 0, 8);
    return 36;
  },
  palace(g, l) {
    const C = l.id === 'dilkusha' ? '#b9a489' : CREAM;
    box(g, C, 46, 12, 20, 0, 0, 0);
    box(g, l.id === 'dilkusha' ? '#a58f75' : '#d9c8a8', 48, 1.1, 22, 0, 12, 0);
    // central dome
    cyl(g, C, 3.4, 3.6, 2.2, 0, 13.1, -2);
    dome(g, l.id === 'dilkusha' ? '#a58f75' : '#c9b98f', 3.8, 0, 15.3, -2);
    // corner turrets
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(g, C, 5.4, 16.5, 5.4, sx * 21.5, 0, sz * 8.5);
      dome(g, l.id === 'dilkusha' ? '#a58f75' : '#c9b98f', 2.4, sx * 21.5, 16.5, sz * 8.5);
    }
    // portico
    box(g, C, 15, 1.2, 4.8, 0, 0, 12.3);
    for (let i = -2.5; i <= 2.5; i++) cyl(g, C, 0.55, 0.62, 9, i * 2.2, 1.2, 14, 10);
    box(g, C, 15, 1.3, 5.2, 0, 10.2, 12.6);
    box(g, l.id === 'dilkusha' ? '#a58f75' : '#d9c8a8', 11, 1.8, 4.6, 0, 11.5, 12.6);
    box(g, l.id === 'dilkusha' ? '#a58f75' : '#d9c8a8', 6, 1.2, 4.6, 0, 13.3, 12.6);
    // windows
    for (let i = -3; i <= 3; i++) box(g, DARK, 1.8, 3.4, 0.4, i * 5.8, 4.4, 10.15);
    return 21;
  },
  zoo(g) {
    for (const sx of [-1, 1]) {
      box(g, SAND, 3.4, 9.5, 3.4, sx * 9.5, 0, 0);
      box(g, SAND_D, 4.2, 1, 4.2, sx * 9.5, 0, 0);
      dome(g, GOLD, 1.9, sx * 9.5, 9.5, 0);
      box(g, SAND_D, 12, 3.6, 1.6, sx * 18, 0, 0);
    }
    box(g, SAND, 22.5, 2.2, 3.8, 0, 9.4, 0);
    box(g, SAND_D, 23.5, 0.8, 4.5, 0, 11.6, 0);
    box(g, GOLD, 13.5, 4.2, 0.5, 0, 9.2, 1.9);
    box(g, GREEN, 12.6, 3.4, 0.7, 0, 9.6, 1.95);
    box(g, '#d9c9a8', 5, 3.2, 4, 14.5, 0, 5.5);
    box(g, GREEN, 5.6, 1.0, 4.6, 14.5, 3.2, 5.5);
    return 15;
  },
  golddome(g) {
    box(g, CREAM, 46, 3, 34, 0, 0, 0);
    box(g, WHITE, 34, 10.5, 21, 0, 3, 0);
    box(g, WHITE, 22, 2.4, 15, 0, 13.5, 0);
    cyl(g, GOLD_D, 6.6, 7.0, 2.8, 0, 15.9, 0);
    dome(g, GOLD, 7.4, 0, 18.7, 0, 1.08);
    cyl(g, GOLD_D, 0.3, 0.45, 2.6, 0, 26.8, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(g, WHITE, 1.0, 1.3, 15, sx * 17, 3, sz * 10.5);
        cyl(g, GOLD, 1.35, 1.35, 1.3, sx * 17, 18, sz * 10.5);
        dome(g, GOLD, 1.6, sx * 17, 19.3, sz * 10.5);
      }
      box(g, DARK, 2.8, 5.2, 0.5, sx * 9, 3.6, 10.6);
    }
    box(g, DARK, 4.4, 6.4, 0.5, 0, 3.6, 10.6);
    box(g, SAND_D, 18, 1.2, 5, 0, 0, 19);
    return 30;
  },
};

// ---------- Floating label sprite ----------
export function makeLabel(name, sub, accent = '#e7b64b') {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 168;
  const x = c.getContext('2d');
  const rr = (x0, y0, w, h, r) => {
    x.beginPath(); x.moveTo(x0 + r, y0); x.lineTo(x0 + w - r, y0); x.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
    x.lineTo(x0 + w, y0 + h - r); x.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h); x.lineTo(x0 + r, y0 + h);
    x.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); x.lineTo(x0, y0 + r); x.quadraticCurveTo(x0, y0, x0 + r, y0); x.closePath();
  };
  x.fillStyle = 'rgba(17, 12, 9, 0.82)'; rr(8, 8, 624, 152, 34); x.fill();
  x.strokeStyle = accent; x.lineWidth = 4; rr(8, 8, 624, 152, 34); x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = accent; x.font = '700 46px "Segoe UI", system-ui, Arial, sans-serif';
  x.fillText(name, 320, 60, 580);
  x.fillStyle = '#eadfc9'; x.font = '500 26px "Segoe UI", system-ui, Arial, sans-serif';
  x.fillText(sub, 320, 114, 580);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(42, 11.025, 1);
  sp.center.set(0.5, 0);
  return sp;
}

// ---------- Beacon (tall light column + ground ring) ----------
export function makeBeacon(color, height = 90) {
  const g = new THREE.Group();
  const colMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const col = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 7.5, height, 18, 1, true), colMat);
  col.position.y = height / 2; g.add(col);
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const r1 = new THREE.Mesh(new THREE.RingGeometry(9, 11.5, 36), ringMat);
  r1.rotation.x = -Math.PI / 2; r1.position.y = 0.5; g.add(r1);
  const r2 = new THREE.Mesh(new THREE.RingGeometry(13, 14.2, 36), ringMat);
  r2.rotation.x = -Math.PI / 2; r2.position.y = 0.5; g.add(r2);
  g.userData = { r1, r2, col };
  return g;
}

export function buildLandmark(l, scene) {
  const g = new THREE.Group();
  const builder = BUILDERS[l.kind];
  const height = builder ? builder(g, l) : 12;
  if (!builder) { box(g, SAND, 14, 12, 14, 0, 0, 0); }
  const label = makeLabel(l.name, l.sub);
  label.position.y = height + 6;
  g.add(label);
  g.position.set(l.x, 0, l.z);
  g.name = 'landmark:' + l.id;
  scene.add(g);
  return { group: g, label, height };
}
