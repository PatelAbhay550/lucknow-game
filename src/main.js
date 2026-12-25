// Lucknow: Nawabi Streets — game bootstrap, driving, missions and HUD.
import * as THREE from 'three';
import './style.css';
import { buildWorld } from './world.js';
import { buildLandmark, makeBeacon } from './landmarks.js';
import { buildProps } from './props.js';
import { Minimap } from './minimap.js';

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const canvas = $('gl');
const el = {
  hud: $('hud'), cash: $('cash'), found: $('found'), deliveries: $('deliveries'),
  mTag: $('mTag'), mTimer: $('mTimer'), mTitle: $('mTitle'), mSub: $('mSub'), mFill: $('mFill'),
  toasts: $('toasts'), speed: $('speed'), road: $('road'), minimap: $('minimap'),
  start: $('start'), playBtn: $('playBtn'), pause: $('pause'), resumeBtn: $('resumeBtn'),
  loading: $('loading'), loadMsg: $('loadMsg'), loadFill: $('loadFill'),
};

// ---------- Renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);

const SKY = '#efc9a0';
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 320, 1550);

// Far plane sits just past the end of the fog, so far city blocks are not drawn.
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 1, 1800);

const hemi = new THREE.HemisphereLight(0xfff1dc, 0x9c8672, 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd9a8, 1.15);
sun.position.set(-700, 900, 520);
scene.add(sun);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (minimap) minimap.resize();
});

// ---------- Game state ----------
let state = 'loading'; // loading | menu | playing | paused
let data = null, world = null, minimap = null;
const landmarks = []; // { l, model, beacon, discovered, phase }
let mission = null;
let missionCooldown = 1.2;
let lastDropId = null;
let cash = 0, deliveries = 0;
const discovered = new Set();
const discoveryGoal = 12;

// ---------- Player (auto rickshaw) ----------
const player = { x: 0, z: 0, h: 0, v: 0, steer: 0, radius: 1.5 };
const MAX_FWD = 23, MAX_REV = 7;
let autoRoot = null, autoBody = null;
const wheels = [];
let cameraPos = new THREE.Vector3(), cameraLook = new THREE.Vector3();

function lam(color) { return new THREE.MeshLambertMaterial({ color }); }

// The player's auto rickshaw: an open passenger seat, driver, canopy and three wheels.
function buildAuto() {
  autoRoot = new THREE.Group();
  autoBody = new THREE.Group();
  autoRoot.add(autoBody);
  const GREEN = '#2c8b57', GREEN_D = '#1e6a43', GREEN_L = '#35a065';
  const YELLOW = '#f1c232', YELLOW_D = '#d5a41d';
  const GLASS = '#22343d', SEAT = '#5b3b26', SKIN = '#b97a4e', SHIRT = '#e9e2d2', TURBAN = '#d9543a', CHROME = '#d2c9b6';
  const B = (color, w, h, d, x, yb, z, rz = 0, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color));
    m.position.set(x, yb + h / 2, z); m.rotation.z = rz; m.rotation.y = ry; autoBody.add(m); return m;
  };
  const C = (color, rt, rb, h, x, yb, z, seg = 10) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg).translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, lam(color));
    m.position.set(x, yb, z); autoBody.add(m); return m;
  };
  const S = (mat, r, x, y, z, seg = 12) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)), mat);
    m.position.set(x, y, z); autoBody.add(m); return m;
  };
  // chassis, floor and lower green body
  B(GREEN_D, 2.75, 0.26, 1.30, 0, 0.38, 0);
  B(GREEN_D, 2.55, 0.10, 1.42, -0.05, 0.62, 0);
  B(GREEN, 2.30, 0.40, 1.40, -0.10, 0.70, 0);
  // rear panel, window and plate
  B(GREEN_D, 0.12, 0.95, 1.36, -1.22, 0.72, 0);
  B('#26363e', 0.05, 0.30, 0.86, -1.29, 1.38, 0);
  B('#efe7d2', 0.06, 0.15, 0.46, -1.30, 0.68, 0);
  // canopy frame and roof
  for (const sz of [-1, 1]) B(GREEN_D, 1.60, 0.09, 0.09, -0.42, 1.62, sz * 0.67);
  B(YELLOW, 1.95, 0.12, 1.48, -0.45, 2.06, 0);
  B(YELLOW_D, 0.95, 0.10, 1.44, 0.42, 2.04, 0);
  B(YELLOW_D, 0.08, 0.15, 1.44, 0.88, 1.98, 0);
  // rolled canopy at the back
  {
    const g = new THREE.CylinderGeometry(0.13, 0.13, 1.42, 10).rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, lam(YELLOW_D)); m.position.set(-1.44, 2.02, 0); autoBody.add(m);
  }
  // passenger seat
  B(SEAT, 0.16, 0.62, 1.12, -0.94, 0.86, 0);
  B(SEAT, 0.60, 0.14, 1.12, -0.62, 0.92, 0);
  // driver seat, driver, turban and arms
  B(SEAT, 0.42, 0.12, 0.50, 0.10, 0.90, 0);
  B(SEAT, 0.12, 0.50, 0.50, -0.13, 0.98, 0);
  B(SHIRT, 0.30, 0.50, 0.42, 0.14, 1.02, 0);
  S(lam(SKIN), 0.155, 0.20, 1.70, 0, 10);
  S(lam(TURBAN), 0.185, 0.19, 1.83, 0, 8);
  for (const sz of [-1, 1]) B(SHIRT, 0.42, 0.10, 0.10, 0.34, 1.32, sz * 0.24, -0.22);
  // handlebar
  {
    const g = new THREE.CylinderGeometry(0.035, 0.035, 0.86, 8).rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, lam(CHROME)); m.position.set(0.52, 1.34, 0); autoBody.add(m);
  }
  C(CHROME, 0.035, 0.035, 0.40, 0.46, 0.96, 0);
  // windshield
  B(GLASS, 0.07, 0.80, 1.10, 0.68, 1.40, 0, -0.26);
  // front cowl and nose
  B(GREEN, 0.60, 0.92, 1.18, 0.90, 0.74, 0);
  B(GREEN_L, 0.08, 0.34, 1.04, 1.20, 0.74, 0);
  B(YELLOW_D, 0.36, 0.62, 1.02, 1.24, 0.68, 0);
  B('#2a2a2a', 0.12, 0.16, 1.16, 1.44, 0.48, 0);
  // lights
  S(new THREE.MeshBasicMaterial({ color: '#fff3c4' }), 0.15, 1.44, 1.2, 0, 10);
  B('#e08a2b', 0.08, 0.10, 0.16, 1.40, 1.02, 0.42);
  B('#e08a2b', 0.08, 0.10, 0.16, 1.40, 1.02, -0.42);
  B('#b83b2e', 0.06, 0.18, 0.26, -1.29, 0.98, 0.44);
  B('#b83b2e', 0.06, 0.18, 0.26, -1.29, 0.98, -0.44);
  // front fender and fork
  B(GREEN_D, 0.92, 0.12, 0.42, 1.05, 0.66, 0);
  C(CHROME, 0.035, 0.035, 0.48, 1.05, 0.36, 0.11, 6);
  C(CHROME, 0.035, 0.035, 0.48, 1.05, 0.36, -0.11, 6);
  // wheels with hubs
  const wg = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 14);
  wg.rotateX(Math.PI / 2);
  const wm = lam('#1b1b1b');
  for (const [wx, wz, ww] of [[1.05, 0, 0.18], [-0.86, 0.64, 0.24], [-0.86, -0.64, 0.24]]) {
    const w = new THREE.Mesh(wg, wm);
    w.scale.z = ww / 0.22;
    w.position.set(wx, 0.34, wz);
    autoBody.add(w); wheels.push(w);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.26, 10).rotateX(Math.PI / 2), lam('#d7c79b'));
    hub.position.set(wx, 0.34, wz); autoBody.add(hub);
  }
  autoRoot.rotation.y = 0;
  scene.add(autoRoot);
}

// ---------- Input ----------
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if (e.code === 'KeyR' && state === 'playing') resetToRoad();
  if (e.code === 'Enter' && state === 'menu') startGame();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); releaseTouchKeys(); if (state === 'playing') togglePause(); });

// ---------- Touch controls (on-screen buttons on phones and tablets) ----------
const isTouch = window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0;
if (isTouch) document.body.classList.add('touch');
const touchKeys = new Set();
for (const btn of document.querySelectorAll('#touch [data-key]')) {
  const code = btn.dataset.key;
  const press = (e) => {
    e.preventDefault();
    touchKeys.add(code);
    keys.add(code);
    btn.classList.add('down');
    try { btn.setPointerCapture(e.pointerId); } catch { /* not all browsers support it */ }
  };
  const release = () => {
    touchKeys.delete(code);
    keys.delete(code);
    btn.classList.remove('down');
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
const tReset = $('tReset');
if (tReset) {
  tReset.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state === 'playing') resetToRoad();
  });
  tReset.addEventListener('contextmenu', (e) => e.preventDefault());
}
function releaseTouchKeys() {
  for (const code of touchKeys) keys.delete(code);
  touchKeys.clear();
  for (const b of document.querySelectorAll('#touch .down')) b.classList.remove('down');
}

// ---------- HUD helpers ----------
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
function setCash(n) { cash = n; el.cash.textContent = Math.round(n).toLocaleString('en-IN'); }
function updateStats() {
  el.found.textContent = `${discovered.size} / ${discoveryGoal}`;
  el.deliveries.textContent = String(deliveries);
}
function toast(html, ms = 4600) {
  const d = document.createElement('div');
  d.className = 'toast'; d.innerHTML = html;
  el.toasts.appendChild(d);
  while (el.toasts.children.length > 4) el.toasts.removeChild(el.toasts.firstChild);
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 420); }, ms);
}
function setLoad(pct, msg) {
  el.loadFill.style.width = pct + '%';
  if (msg) el.loadMsg.textContent = msg;
}

// ---------- Boot ----------
async function boot() {
  try {
    setLoad(12, 'Loading the map of Lucknow…');
    const res = await fetch(`${import.meta.env.BASE_URL}data/lucknow.json`);
    if (!res.ok) throw new Error('map data HTTP ' + res.status);
    data = await res.json();
    setLoad(38, 'Building streets, river and parks…');
    await nextFrame();
    world = buildWorld(data, scene);
    setLoad(70, 'Raising the landmarks…');
    await nextFrame();

    // landmarks
    for (let i = 0; i < data.landmarks.length; i++) {
      const l = data.landmarks[i];
      const model = buildLandmark(l, scene);
      const beacon = makeBeacon('#ffd27a', 120);
      beacon.position.set(l.x, 0, l.z);
      beacon.userData.phase = i * 1.3;
      scene.add(beacon);
      landmarks.push({ l, model, beacon, discovered: false });
    }
    // mission beacons
    missionPickupBeacon = makeBeacon('#63d2ff', 100); missionPickupBeacon.visible = false; scene.add(missionPickupBeacon);
    missionDropBeacon = makeBeacon('#7fe08a', 100); missionDropBeacon.visible = false; scene.add(missionDropBeacon);

    buildAuto();

    setLoad(80, 'Planting trees and adding traffic…');
    await nextFrame();
    window.__lucknowProps = buildProps(data, world, scene, data.landmarks).counts;

    setLoad(90, 'Drawing the minimap…');
    await nextFrame();
    minimap = new Minimap(data, el.minimap);

    // start position: on a main road near Hazratganj so the street is open around the auto
    const ganj = data.landmarks.find((l) => l.id === 'ganj') || data.landmarks[0];
    const start = mainRoadStart(ganj.x, ganj.z);
    if (start) {
      player.x = start.x; player.z = start.z;
      player.h = Math.atan2(start.dz, start.dx);
    }
    placeAuto(0);
    cameraPos.set(player.x - Math.cos(player.h) * 13.5, 7.4, player.z - Math.sin(player.h) * 13.5);
    cameraLook.set(player.x + Math.cos(player.h) * 8, 1.8, player.z + Math.sin(player.h) * 8);
    camera.position.copy(cameraPos); camera.lookAt(cameraLook);
    updateRoadLabel();

    setLoad(100, 'Ready.');
    await nextFrame();
    el.loading.classList.add('hidden');
    el.start.classList.remove('hidden');
    state = 'menu';
    last = performance.now();
    requestAnimationFrame(frame);
  } catch (err) {
    console.error(err);
    el.loadMsg.textContent = 'Could not load the game: ' + (err && err.message ? err.message : err);
    el.loadFill.style.width = '100%';
  }
}
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

// Nearest point on a main road (besides service lanes and tiny lanes) to a place.
function mainRoadStart(x, z) {
  const wanted = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified']);
  const widths = data.widths;
  let best = null, bestD = Infinity;
  for (const r of data.roads) {
    if (!wanted.has(r.c)) continue;
    const hw = (widths[r.c] || 6) / 2;
    for (let i = 2; i < r.p.length; i += 2) {
      const ax = r.p[i - 2], az = r.p[i - 1], bx = r.p[i], bz = r.p[i + 1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      if (l2 < 4) continue;
      let t = ((x - ax) * dx + (z - az) * dz) / l2;
      t = Math.max(0, Math.min(1, t));
      const px = ax + t * dx, pz = az + t * dz;
      const d = Math.hypot(x - px, z - pz) - hw;
      if (d < bestD) {
        bestD = d;
        const l = Math.sqrt(l2);
        best = { x: px, z: pz, dx: dx / l, dz: dz / l };
      }
    }
  }
  return best;
}

let missionPickupBeacon = null, missionDropBeacon = null;

// ---------- Start / pause ----------
function startGame() {
  if (state !== 'menu') return;
  state = 'playing';
  el.start.classList.add('hidden');
  el.hud.classList.remove('hidden');
  keys.clear();
  releaseTouchKeys();
  startMission(null);
  toast(`Welcome to <b>Lucknow</b>. Follow the blue light to pick up your first chai order.`, 6000);
  last = performance.now();
}
function togglePause() {
  if (state === 'playing') {
    state = 'paused';
    el.pause.classList.remove('hidden');
    releaseTouchKeys();
  } else if (state === 'paused') {
    state = 'playing';
    el.pause.classList.add('hidden');
    keys.clear();
    releaseTouchKeys();
    last = performance.now();
  }
}
el.playBtn.addEventListener('click', startGame);
el.resumeBtn.addEventListener('click', togglePause);

// ---------- Missions ----------
function dist2d(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

function startMission(prevDropId) {
  const pool = data.landmarks.filter((l) => l.id !== prevDropId);
  // pickup: prefer landmarks away from the player
  const far = pool.filter((l) => dist2d(l.x, l.z, player.x, player.z) > 500);
  let pickup = (far.length ? far : pool)[Math.floor(Math.random() * (far.length ? far.length : pool.length))];
  if (prevDropId && pickup.id === prevDropId) pickup = pool[(Math.floor(Math.random() * pool.length) + 1) % pool.length];
  const drops = data.landmarks.filter((l) => l.id !== pickup.id && dist2d(l.x, l.z, pickup.x, pickup.z) > 900);
  const dPool = drops.length ? drops : data.landmarks.filter((l) => l.id !== pickup.id);
  const drop = dPool[Math.floor(Math.random() * dPool.length)];
  const dist = dist2d(pickup.x, pickup.z, drop.x, drop.z);
  const timeTotal = Math.round(Math.max(42, dist / 12 + 16));
  mission = {
    pickup, drop, dist, state: 'pickup', timeLeft: 0, timeTotal, picked: false,
  };
  el.mTag.textContent = 'CHAI ORDER';
  el.mTitle.innerHTML = `Pick up the chai at <b style="color:#fff3d6">${pickup.name}</b>`;
  el.mSub.textContent = `Then deliver it to ${drop.name}.`;
  el.mTimer.textContent = '';
  el.mTimer.classList.remove('warn');
  el.mFill.style.width = '100%';
  el.mFill.style.background = '';
  missionPickupBeacon.position.set(pickup.x, 0, pickup.z); missionPickupBeacon.visible = true;
  missionDropBeacon.visible = false;
}

function updateMission(dt) {
  if (missionCooldown > 0) {
    missionCooldown -= dt;
    if (missionCooldown <= 0 && !mission) startMission(lastDropId);
    return;
  }
  if (!mission) { missionCooldown = 1.6; return; }
  if (mission.state === 'pickup') {
    if (dist2d(player.x, player.z, mission.pickup.x, mission.pickup.z) < 30) {
      mission.state = 'drop';
      mission.picked = true;
      mission.timeLeft = mission.timeTotal;
      missionPickupBeacon.visible = false;
      missionDropBeacon.position.set(mission.drop.x, 0, mission.drop.z);
      missionDropBeacon.visible = true;
      el.mTag.textContent = 'DELIVER';
      el.mTitle.innerHTML = `Deliver the chai to <b style="color:#fff3d6">${mission.drop.name}</b>`;
      el.mSub.textContent = `${Math.round(mission.dist)} m away · follow the green light`;
      toast(`Chai picked up at <b>${mission.pickup.name}</b>. Deliver it to <b>${mission.drop.name}</b> in ${mission.timeTotal} s.`);
    }
  } else if (mission.state === 'drop') {
    mission.timeLeft -= dt;
    const t = Math.max(0, mission.timeLeft);
    el.mTimer.textContent = `${Math.ceil(t)} s`;
    el.mTimer.classList.toggle('warn', t < 12);
    el.mFill.style.width = Math.max(0, Math.min(100, (t / mission.timeTotal) * 100)) + '%';
    el.mFill.style.background = t < 12 ? 'linear-gradient(90deg,#a8351f,#ff8a6b)' : '';
    if (dist2d(player.x, player.z, mission.drop.x, mission.drop.z) < 30) {
      const base = 90 + Math.round(mission.dist * 0.06 / 10) * 10;
      const tip = Math.min(120, Math.round(Math.max(0, t) * 0.5 / 5) * 5);
      const total = base + tip;
      setCash(cash + total);
      deliveries++;
      updateStats();
      toast(`Order delivered at <b>${mission.drop.name}</b>! <b>+${inr(total)}</b>${tip > 0 ? ` (tip ${inr(tip)})` : ''}`);
      lastDropId = mission.drop.id;
      missionDropBeacon.visible = false;
      mission = null;
      missionCooldown = 2.4;
      el.mTag.textContent = 'CHAI ORDER';
      el.mTitle.textContent = 'Next order coming…';
      el.mSub.textContent = '';
      el.mTimer.textContent = '';
      el.mFill.style.width = '100%';
    } else if (mission.timeLeft <= 0) {
      toast(`Too late. The chai went cold at <b>${mission.drop.name}</b>. A new order is coming.`);
      lastDropId = mission.drop.id;
      missionDropBeacon.visible = false;
      mission = null;
      missionCooldown = 2.0;
      el.mTag.textContent = 'CHAI ORDER';
      el.mTitle.textContent = 'Next order coming…';
      el.mSub.textContent = '';
      el.mTimer.textContent = '';
      el.mFill.style.width = '100%';
    }
  }
}

// ---------- Discovery ----------
function updateDiscovery() {
  for (const lm of landmarks) {
    if (lm.discovered) continue;
    if (dist2d(player.x, player.z, lm.l.x, lm.l.z) < 95) {
      lm.discovered = true;
      discovered.add(lm.l.id);
      setCash(cash + 50);
      updateStats();
      toast(`<b>${lm.l.name}</b> found (${discovered.size}/${discoveryGoal}) · +₹50<br><span style="color:#c8b99f">${lm.l.fact}</span>`, 8500);
    }
  }
}

// ---------- Driving model ----------
function placeAuto(dt) {
  if (!autoRoot) return;
  autoRoot.position.set(player.x, 0, player.z);
  autoRoot.rotation.y = -player.h;
  const accel = ((keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0) - ((keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0);
  const targetRoll = -player.steer * Math.min(1, Math.abs(player.v) / 12) * 0.11;
  const targetPitch = -accel * 0.025 * Math.min(1, Math.abs(player.v) / 8 + 0.3);
  autoBody.rotation.z += (targetRoll - autoBody.rotation.z) * Math.min(1, dt * 6);
  autoBody.rotation.x += (targetPitch - autoBody.rotation.x) * Math.min(1, dt * 5);
  // wheel spin
  const spin = (player.v * dt) / 0.34;
  for (const w of wheels) w.rotation.z -= spin;
}

let onRoad = true, roadTimer = 0, roadInfo = null;

function physics(dt) {
  const fwd = (keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0;
  const back = (keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0;
  const left = (keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0;
  const right = (keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0;
  const hand = keys.has('Space');
  const steerTarget = right - left;

  // steering smoothing
  player.steer += (steerTarget - player.steer) * Math.min(1, dt * 8);

  // longitudinal
  let v = player.v;
  const maxF = onRoad ? MAX_FWD : MAX_FWD * 0.55;
  if (fwd && !back) {
    if (v < 0) v += 22 * dt;
    else v += 9.5 * (1 - Math.min(1, v / maxF) * 0.7) * dt;
  } else if (back && !fwd) {
    if (v > 0.4) v -= 21 * dt;
    else v -= 7 * (1 - Math.min(1, -v / MAX_REV) * 0.6) * dt;
  } else {
    v -= Math.sign(v) * Math.min(Math.abs(v), (2.6 + Math.abs(v) * 0.34) * dt);
  }
  if (hand) v -= Math.sign(v) * Math.min(Math.abs(v), 28 * dt);
  if (!onRoad) v -= Math.sign(v) * Math.min(Math.abs(v), Math.abs(v) * 0.9 * dt);
  v = Math.max(-MAX_REV, Math.min(maxF, v));

  // heading change (speed dependent turn radius)
  const omega = player.steer * v / (6 + 0.72 * Math.abs(v));
  player.h += omega * dt;

  // move
  let nx = player.x + Math.cos(player.h) * v * dt;
  let nz = player.z + Math.sin(player.h) * v * dt;
  const res = world.collide(nx, nz, player.radius);
  if (res.hit) {
    if (v > 6) v *= 0.5; else v *= 0.75;
    nx = res.x; nz = res.z;
  }
  // world edge
  const b = world.bbox, m = 30;
  if (nx < b[0] + m || nx > b[2] - m || nz < b[1] + m || nz > b[3] - m) {
    nx = Math.max(b[0] + m, Math.min(b[2] - m, nx));
    nz = Math.max(b[1] + m, Math.min(b[3] - m, nz));
    v *= 0.6;
  }
  player.x = nx; player.z = nz; player.v = v;

  // road check (throttled)
  roadTimer -= dt;
  if (roadTimer <= 0) {
    roadTimer = 0.2;
    roadInfo = world.nearestRoad(player.x, player.z);
    onRoad = !roadInfo || roadInfo.dist < 3.0;
    updateRoadLabel();
  }
  placeAuto(dt);
}

let lastRoadText = '';
function updateRoadLabel() {
  if (!roadInfo) { el.road.textContent = '—'; return; }
  let txt;
  if (!onRoad && roadInfo.dist >= 3.0) txt = roadInfo.dist > 40 ? 'Off the map roads' : 'Off road';
  else if (roadInfo.name) txt = roadInfo.name;
  else txt = roadInfo.cls === 'service' ? 'Service lane' : 'Unnamed road';
  if (txt !== lastRoadText) { lastRoadText = txt; el.road.textContent = txt; }
}

function resetToRoad() {
  const r = world.nearestRoad(player.x, player.z);
  if (!r) return;
  player.x = r.x; player.z = r.z; player.v = 0; player.steer = 0;
  player.h = Math.atan2(r.dz, r.dx);
  placeAuto(0);
  toast('Back on the road.');
}

// ---------- Camera ----------
function updateCamera(dt) {
  const speedK = Math.min(1, Math.abs(player.v) / MAX_FWD);
  const fx = Math.cos(player.h), fz = Math.sin(player.h);
  let back = 13.5 + speedK * 4.5;
  // pull the camera in when a building stands right behind the auto
  let camDist = 4.2;
  for (let s = back; s >= 4.2; s -= 1.1) {
    if (!world.collide(player.x - fx * s, player.z - fz * s, 1.2).hit) { camDist = s; break; }
  }
  const desiredX = player.x - fx * camDist, desiredZ = player.z - fz * camDist;
  const desiredY = 7.4 + speedK * 0.6 - (back - camDist) * 0.12;
  const k = 1 - Math.exp(-dt * 4.2);
  cameraPos.x += (desiredX - cameraPos.x) * k;
  cameraPos.y += (desiredY - cameraPos.y) * k;
  cameraPos.z += (desiredZ - cameraPos.z) * k;
  const lk = 1 - Math.exp(-dt * 6);
  cameraLook.x += (player.x + fx * 8 - cameraLook.x) * lk;
  cameraLook.y += (1.8 - cameraLook.y) * lk;
  cameraLook.z += (player.z + fz * 7 - cameraLook.z) * lk;
  camera.position.copy(cameraPos);
  camera.lookAt(cameraLook);
  const targetFov = 56 + speedK * 11;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
  }
}

// ---------- Beacons / labels animation ----------
let animTime = 0;
function animateBeacons(dt) {
  animTime += dt;
  const all = [missionPickupBeacon, missionDropBeacon];
  for (const lm of landmarks) all.push(lm.beacon);
  for (const bc of all) {
    if (!bc || !bc.visible) continue;
    const u = bc.userData;
    u.r1.rotation.z += dt * 0.7;
    u.r2.rotation.z -= dt * 0.45;
    const ph = u.phase || 0;
    u.col.material.opacity = 0.13 + 0.05 * Math.sin(animTime * 2.2 + ph);
  }
  // landmark labels: show when close, or when discovered
  for (const lm of landmarks) {
    const d = dist2d(player.x, player.z, lm.l.x, lm.l.z);
    lm.model.label.visible = lm.discovered || d < 560;
    lm.beacon.visible = !lm.discovered;
  }
}

// ---------- HUD per-frame ----------
function updateHud() {
  const kmh = Math.round(Math.abs(player.v) * 3.6);
  el.speed.textContent = kmh;
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (!(dt > 0)) dt = 0.016;
  dt = Math.min(dt, 0.05);

  if (state === 'playing') {
    physics(dt);
    updateMission(dt);
    updateDiscovery();
    updateCamera(dt);
    updateHud();
  } else if (state === 'menu') {
    // gentle camera drift behind the auto
    const fx = Math.cos(player.h), fz = Math.sin(player.h);
    animTime += dt;
    const sway = Math.sin(animTime * 0.35) * 2.2;
    camera.position.set(player.x - fx * 14 + sway * 0.4, 7.6 + Math.sin(animTime * 0.3) * 0.3, player.z - fz * 14 + sway);
    camera.lookAt(player.x + fx * 8, 1.8, player.z + fz * 8);
  }

  if (state !== 'loading') {
    animateBeacons(state === 'playing' ? dt : 0);
    if (autoRoot) {
      autoRoot.position.set(player.x, 0, player.z);
      autoRoot.rotation.y = -player.h;
    }
  }

  renderer.render(scene, camera);
  if (minimap && state !== 'loading') {
    let missionMarkers = null;
    if (mission) {
      missionMarkers = {
        pickup: mission.state === 'pickup' && !mission.picked ? mission.pickup : null,
        drop: mission.state === 'drop' ? mission.drop : null,
        picked: mission.picked,
      };
    }
    minimap.draw({ x: player.x, z: player.z, h: player.h }, discovered, missionMarkers);
  }
}

// Debug hooks (also handy for quick checks from the browser console).
window.__lucknow = {
  teleport(x, z, h = 0) {
    player.x = x; player.z = z; player.h = h; player.v = 0; player.steer = 0;
    placeAuto(0);
    cameraPos.set(x - Math.cos(h) * 13.5, 7.4, z - Math.sin(h) * 13.5);
    cameraLook.set(x + Math.cos(h) * 8, 1.8, z + Math.sin(h) * 8);
    camera.position.copy(cameraPos); camera.lookAt(cameraLook);
    updateRoadLabel();
  },
  info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
  scene,
  state: () => ({
    x: player.x, z: player.z, h: player.h, v: player.v, cash, deliveries, state,
    discovered: [...discovered],
    mission: mission ? { pickup: mission.pickup.id, drop: mission.drop.id, state: mission.state, timeLeft: mission.timeLeft } : null,
  }),
};

boot();
