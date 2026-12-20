// Lantern Courier — main loop, input, game states and screenshot poses.
// Fly a lantern-laden seaplane up a dusk river canyon, thread eight glowing
// rings over the town and bridges, then land on the buoy lane.

import { buildWorld, riverCenterX } from './world.js';
import { createFlight, updateFlight, takeOffAgain } from './flight.js';
import {
  makeCamera, drawSky, drawStarsAndClouds, drawTerrain, drawObjects,
  drawRings, drawAircraftChase, drawCockpit, project,
} from './render.js';
import { drawHud, drawTitleOverlay, drawEndOverlay, drawPauseOverlay } from './hud.js';
import { CourierAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed')) || 20261220;

let world = buildWorld(seed);
let flight = createFlight();
let view = 'chase';
let vista = false;
let best = 0;
try { best = Number(localStorage.getItem('lantern-courier-best')) || 0; } catch { best = 0; }
const audio = new CourierAudio();
const keys = new Set();
const mouse = { x: 0.5, y: 0.5, active: false, lastMove: -9 };
let particles = [];
let prevRing = 0;
let prevState = flight.state;
let renderTime = 0;

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function resetRun(startFlying) {
  world = buildWorld(seed);
  flight = createFlight();
  particles = [];
  prevRing = 0;
  prevState = flight.state;
  if (startFlying) beginFlight();
}

function beginFlight() {
  flight.state = 'flying';
  flight.message = 'Follow the gold ring up the river';
  flight.messageUntil = flight.time + 3;
  statusEl.textContent = 'Flying. Thread the gold lantern rings.';
}

function poseForScreenshot(name) {
  resetRun(false);
  flight.state = 'flying';
  const set = (patch) => Object.assign(flight, patch);
  if (name === 'cover') {
    const ring = world.rings[2];
    world.rings[0].passed = world.rings[1].passed = true;
    set({ ringIndex: 2, x: ring.x - 46, y: ring.y - 6, z: ring.z - 520, heading: 0.09,
      roll: -0.30, pitch: 0.03, speed: 64, throttle: 0.74, fuel: 79, hull: 96,
      score: 1840, time: 74, agl: 170, message: 'Lantern ring 2 of 8  +920', messageUntil: 999 });
    prevRing = 2;
  } else if (name === 'cockpit') {
    const ring = world.rings[3];
    world.rings.forEach((r, i) => { r.passed = i < 3; });
    set({ ringIndex: 3, x: ring.x + 30, y: ring.y - 14, z: ring.z - 560, heading: -0.05,
      roll: 0.20, pitch: 0.05, speed: 59, throttle: 0.68, fuel: 66, hull: 100,
      score: 2760, time: 132, agl: 260, message: '', messageUntil: 0 });
    view = 'cockpit'; prevRing = 3;
  } else if (name === 'vista') {
    world.rings.forEach((r, i) => { r.passed = i < 3; });
    const ring = world.rings[3];
    set({ ringIndex: 3, x: ring.x - 95, y: 468, z: ring.z - 780, heading: Math.atan2(95, 780),
      roll: -0.38, pitch: -0.04, speed: 71, throttle: 0.58, fuel: 71, hull: 92,
      score: 2760, time: 128, agl: 430, message: '', messageUntil: 0 });
    vista = true; prevRing = 3;
  } else if (name === 'finish') {
    world.rings.forEach((r) => { r.passed = true; });
    set({ ringIndex: 8, x: riverCenterX(6640) - 24, y: 172, z: 6640, heading: 0.03,
      roll: 0.10, pitch: -0.07, speed: 52, throttle: 0.34, fuel: 38, hull: 88,
      score: 6840, time: 312, agl: 105,
      message: 'All lanterns lit — land on the buoy lane ahead', messageUntil: 999 });
    prevRing = 8;
  } else if (name === 'title') {
    flight.state = 'title';
    set({ x: riverCenterX(300), y: 260, z: 300, heading: 0.05, roll: -0.16, speed: 60, agl: 220 });
  }
}
if (shot) poseForScreenshot(shot);

function readControls() {
  let rollInput = 0, pitchInput = 0, throttleDelta = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) rollInput -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) rollInput += 1;
  if (keys.has('ArrowUp')) pitchInput += 1;
  if (keys.has('ArrowDown')) pitchInput -= 1;
  if (keys.has('KeyW')) throttleDelta += 0.55;
  if (keys.has('KeyS')) throttleDelta -= 0.55;
  // Mouse steering: offset from screen centre banks and pitches the plane.
  if (mouse.active && renderTime - mouse.lastMove < 4 && rollInput === 0 && pitchInput === 0) {
    rollInput = Math.max(-1, Math.min(1, (mouse.x - 0.5) * 2.6));
    pitchInput = Math.max(-1, Math.min(1, (0.5 - mouse.y) * 2.2));
    if (Math.abs(rollInput) < 0.08) rollInput = 0;
    if (Math.abs(pitchInput) < 0.08) pitchInput = 0;
  }
  return { rollInput, pitchInput, throttleDelta, boost: keys.has('ShiftLeft') || keys.has('ShiftRight') };
}

function burstAtRing() {
  const ring = world.rings[flight.ringIndex - 1];
  if (!ring) return;
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, sp = 14 + Math.random() * 42;
    particles.push({
      x: ring.x, y: ring.y, z: ring.z,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (Math.random() - 0.5) * 20,
      life: 1.15, hue: Math.random(),
    });
  }
}

function stepSimulation(dt) {
  if (shot) { flight.propAngle += dt * 38; return; }
  if (flight.state === 'title') {
    // Gentle autopilot circuit behind the title.
    flight.heading += Math.sin(renderTime * 0.24) * dt * 0.05;
    flight.roll = Math.sin(renderTime * 0.24) * 0.22;
    flight.x += Math.sin(flight.heading) * 34 * dt;
    flight.z += Math.cos(flight.heading) * 34 * dt;
    flight.y = 255 + Math.sin(renderTime * 0.5) * 16;
    flight.propAngle += dt * 34;
    if (flight.z > 2400) { flight.z = 240; flight.x = riverCenterX(240); }
    return;
  }
  updateFlight(flight, world, readControls(), dt);
  if (flight.ringIndex > prevRing) {
    burstAtRing();
    audio.ringChime(flight.lastAccuracy);
    prevRing = flight.ringIndex;
    statusEl.textContent = flight.message;
  }
  if (flight.state !== prevState) {
    if (flight.state === 'crashed') audio.crash();
    if (flight.state === 'finished') {
      audio.fanfare(); audio.splash();
      if (flight.score > best) {
        best = flight.score;
        try { localStorage.setItem('lantern-courier-best', String(best)); } catch { /* private mode */ }
      }
    }
    if (flight.state === 'landed') audio.splash();
    statusEl.textContent = flight.message;
    prevState = flight.state;
  }
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt - 9 * dt; p.z += p.vz * dt; p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
}

function drawParticles(cam) {
  for (const p of particles) {
    const s = project(cam, p.x, p.y, p.z);
    if (!s) continue;
    ctx.fillStyle = p.hue > 0.5 ? `rgba(255,205,110,${p.life})` : `rgba(140,255,200,${p.life})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(1.5, 320 / s.depth), 0, 6.29); ctx.fill();
  }
}

function renderFrame() {
  const w = canvas.width, h = canvas.height;
  const shakeX = flight.shake ? (Math.random() - 0.5) * 14 * flight.shake : 0;
  const shakeY = flight.shake ? (Math.random() - 0.5) * 10 * flight.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  const cam = makeCamera(flight, view, w, h, vista);
  drawSky(ctx, cam, renderTime);
  drawStarsAndClouds(ctx, cam, world, renderTime);
  drawTerrain(ctx, cam);
  drawObjects(ctx, cam, world, renderTime);
  drawRings(ctx, cam, world, flight, renderTime);
  drawParticles(cam);
  if (view === 'cockpit') drawCockpit(ctx, flight, renderTime, w, h);
  else drawAircraftChase(ctx, flight, renderTime, w, h, vista);
  ctx.restore();
  if (flight.state !== 'title') drawHud(ctx, flight, world, w, h, view, audio.muted);
  if (flight.state === 'title') drawTitleOverlay(ctx, w, h, best);
  if (flight.state === 'paused') drawPauseOverlay(ctx, w, h);
  if (flight.state === 'crashed' || flight.state === 'finished') drawEndOverlay(ctx, flight, world, w, h);
  if (flight.state === 'landed') {
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffe2a0';
    ctx.font = `800 ${Math.max(18, h * 0.032)}px system-ui, sans-serif`;
    ctx.fillText('Down on the water — press ENTER to take off again', w / 2, h * 0.30);
  }
}

let lastStamp = performance.now();
function gameLoop(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  renderTime += dt;
  stepSimulation(dt);
  renderFrame();
  audio.update(flight, flight.state === 'flying');
  window.__ready = true;
  requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);

// ---- input ----------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  audio.ensureStarted();
  keys.add(e.code);
  if (e.code === 'KeyM') audio.toggleMute();
  if (e.code === 'KeyC' && flight.state === 'flying') view = view === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (flight.state === 'flying') flight.state = 'paused';
    else if (flight.state === 'paused') flight.state = 'flying';
  }
  if (e.code === 'KeyH' && flight.state === 'flying') flight.state = 'paused'; // help = pause card
  if (e.code === 'KeyR' && flight.state !== 'title') resetRun(true);
  if (e.code === 'Enter' || e.code === 'Space') {
    if (flight.state === 'title') beginFlight();
    else if (flight.state === 'crashed' || flight.state === 'finished') resetRun(true);
    else if (flight.state === 'landed') takeOffAgain(flight);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX / window.innerWidth;
  mouse.y = e.clientY / window.innerHeight;
  mouse.active = true;
  mouse.lastMove = renderTime;
});
canvas.addEventListener('mousedown', () => {
  audio.ensureStarted();
  if (flight.state === 'title') beginFlight();
  else if (flight.state === 'crashed' || flight.state === 'finished') resetRun(true);
  else if (flight.state === 'landed') takeOffAgain(flight);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (flight.state === 'flying') {
    flight.throttle = Math.max(0, Math.min(1, flight.throttle - Math.sign(e.deltaY) * 0.06));
  }
}, { passive: false });

// Small handle for automated play-tests and screenshot tooling.
window.__courier = {
  get flight() { return flight; },
  get world() { return world; },
  start: () => beginFlight(),
  setView: (v) => { view = v; },
};
