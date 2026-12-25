// Round minimap: a prerendered map of Lucknow plus live markers.
const ROAD_MAP_COLORS = {
  trunk: '#f0dfb6', primary: '#e2cfa6', secondary: '#d3c096', tertiary: '#c4b18a',
  unclassified: '#b3a17f', residential: '#a8957a', living_street: '#9b8a72', service: '#8d7f6b',
};
const ROAD_ORDER = ['service', 'living_street', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk'];

export class Minimap {
  constructor(data, canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.landmarks = data.landmarks;
    const bb = data.meta.bbox;
    this.x0 = bb[0] - 100; this.z0 = bb[1] - 100;
    this.w = bb[2] - bb[0] + 200; this.h = bb[3] - bb[1] + 200;
    this.PW = 1500;
    this.mpp = this.w / this.PW;
    this.PH = Math.ceil(this.h / this.mpp);
    this.viewR = 620; // metres from centre to edge
    this.pre = document.createElement('canvas');
    this.pre.width = this.PW; this.pre.height = this.PH;
    this._prerender(data);
    this.resize();
  }

  px(x) { return (x - this.x0) / this.mpp; }
  pz(z) { return (z - this.z0) / this.mpp; }

  _prerender(data) {
    const c = this.pre.getContext('2d');
    const W = this.PW, H = this.PH, mpp = this.mpp;
    c.fillStyle = '#221c15'; c.fillRect(0, 0, W, H);
    const poly = (flat, fill) => {
      c.beginPath();
      for (let i = 0; i < flat.length; i += 2) {
        const x = this.px(flat[i]), z = this.pz(flat[i + 1]);
        if (i === 0) c.moveTo(x, z); else c.lineTo(x, z);
      }
      c.closePath(); c.fillStyle = fill; c.fill();
    };
    for (const g of data.green) poly(g, '#3a5834');
    for (const w of data.water.polys) poly(w, '#255069');
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = '#255069';
    for (const w of data.water.lines) {
      c.lineWidth = Math.max(1.5, w.w / mpp);
      c.beginPath();
      for (let i = 0; i < w.p.length; i += 2) {
        const x = this.px(w.p[i]), z = this.pz(w.p[i + 1]);
        if (i === 0) c.moveTo(x, z); else c.lineTo(x, z);
      }
      c.stroke();
    }
    // rail
    c.strokeStyle = '#6d5d4c'; c.lineWidth = Math.max(1, 2.2 / mpp); c.setLineDash([4, 4]);
    for (const f of data.rail) {
      c.beginPath();
      for (let i = 0; i < f.length; i += 2) {
        const x = this.px(f[i]), z = this.pz(f[i + 1]);
        if (i === 0) c.moveTo(x, z); else c.lineTo(x, z);
      }
      c.stroke();
    }
    c.setLineDash([]);
    // roads, minor first
    const widths = data.widths;
    for (const cls of ROAD_ORDER) {
      c.strokeStyle = ROAD_MAP_COLORS[cls] || '#a8957a';
      c.lineWidth = Math.max(1, (widths[cls] || 6) * 1.15 / mpp);
      c.beginPath();
      for (const r of data.roads) {
        if (r.c !== cls) continue;
        for (let i = 0; i < r.p.length; i += 2) {
          const x = this.px(r.p[i]), z = this.pz(r.p[i + 1]);
          if (i === 0) c.moveTo(x, z); else c.lineTo(x, z);
        }
      }
      c.stroke();
    }
    // dim edge vignette is done in CSS/frame; landmarks drawn live
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const size = Math.max(1, Math.round((rect.width || 212) * dpr));
    if (this.canvas.width !== size) { this.canvas.width = size; this.canvas.height = size; }
    this.size = size;
  }

  draw(player, discovered, mission) {
    const S = this.size || this.canvas.width;
    const c = this.ctx;
    const half = S / 2;
    const k = half / this.viewR; // canvas px per metre
    c.save();
    c.clearRect(0, 0, S, S);
    c.beginPath(); c.arc(half, half, half, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#221c15'; c.fillRect(0, 0, S, S);
    // map slice
    const srcHalf = this.viewR / this.mpp;
    const cx = this.px(player.x), cz = this.pz(player.z);
    c.imageSmoothingEnabled = true;
    c.drawImage(this.pre, cx - srcHalf, cz - srcHalf, srcHalf * 2, srcHalf * 2, 0, 0, S, S);

    // edge clamp helper
    const place = (wx, wz, maxR) => {
      let dx = (wx - player.x) * k, dz = (wz - player.z) * k;
      const d = Math.hypot(dx, dz);
      const lim = half * maxR;
      if (d > lim && d > 0) { dx = (dx / d) * lim; dz = (dz / d) * lim; }
      return [half + dx, half + dz, d];
    };

    // landmarks
    for (const l of this.landmarks) {
      const found = discovered.has(l.id);
      const [mx, my] = place(l.x, l.z, 0.9);
      c.beginPath();
      c.arc(mx, my, found ? 5.5 : 6.5, 0, Math.PI * 2);
      c.fillStyle = found ? '#8fd18a' : '#e7b64b';
      c.fill();
      c.lineWidth = 2; c.strokeStyle = 'rgba(20,14,9,0.9)'; c.stroke();
      if (!found) {
        c.beginPath(); c.arc(mx, my, 11, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(231,182,75,0.45)'; c.lineWidth = 2; c.stroke();
      }
    }

    // mission markers
    const drawMarker = (m, t) => {
      const [mx, my] = place(m.x, m.z, 0.88);
      const pulse = 1 + 0.25 * Math.sin(t * 5);
      c.beginPath(); c.arc(mx, my, 13 * pulse, 0, Math.PI * 2);
      c.strokeStyle = m.color; c.lineWidth = 3; c.globalAlpha = 0.75; c.stroke(); c.globalAlpha = 1;
      c.save(); c.translate(mx, my); c.rotate(Math.PI / 4);
      c.fillStyle = m.color; c.fillRect(-6.5, -6.5, 13, 13);
      c.strokeStyle = 'rgba(20,14,9,0.95)'; c.lineWidth = 2; c.strokeRect(-6.5, -6.5, 13, 13);
      c.restore();
    };
    if (mission) {
      const t = performance.now() / 1000;
      if (mission.pickup && !mission.picked) drawMarker(mission.pickup, t);
      if (mission.drop) drawMarker(mission.drop, t);
    }

    // player arrow
    c.save();
    c.translate(half, half); c.rotate(player.h);
    c.beginPath(); c.moveTo(13, 0); c.lineTo(-8, 8); c.lineTo(-4, 0); c.lineTo(-8, -8); c.closePath();
    c.fillStyle = '#ffffff'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#1a130d'; c.stroke();
    c.restore();

    // north marker
    c.fillStyle = 'rgba(245,234,214,0.75)'; c.font = `700 ${Math.round(S * 0.05)}px "Segoe UI", system-ui, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'top';
    c.fillText('N', half, S * 0.035);

    c.restore();
  }
}
