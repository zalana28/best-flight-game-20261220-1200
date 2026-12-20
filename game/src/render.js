// Canvas 2D renderer: dusk sky, projected terrain mesh, river, town,
// bridges, lanterns, rings, and the seaplane in chase and cockpit views.
// Everything is drawn from code; there are no image assets.

import { terrainHeight, riverCenterX, WORLD } from './world.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function makeCamera(flight, view, width, height, vista) {
  const back = view === 'cockpit' ? 0 : (vista ? 86 : 42);
  const up = view === 'cockpit' ? 4 : (vista ? 34 : 15);
  const fx = Math.sin(flight.heading), fz = Math.cos(flight.heading);
  return {
    x: flight.x - fx * back, y: flight.y + up, z: flight.z - fz * back,
    heading: flight.heading,
    pitch: flight.pitch * 0.42 - (vista ? 0.16 : 0.07),
    roll: flight.roll * 0.52,
    cx: width / 2, cy: height * (view === 'cockpit' ? 0.42 : 0.46),
    focal: height * 1.02, width, height,
  };
}

// Project a world point; returns null behind the camera.
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const right = dx * ch - dz * sh;
  let depth = dx * sh + dz * ch;
  let up = dy;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const d2 = depth * cp + up * sp;
  const u2 = up * cp - depth * sp;
  depth = d2; up = u2;
  if (depth < 6) return null;
  let sx = cam.cx + (right / depth) * cam.focal;
  let sy = cam.cy - (up / depth) * cam.focal;
  if (cam.roll) {
    const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
    const ox = sx - cam.cx, oy = sy - cam.cy;
    sx = cam.cx + ox * cr - oy * sr;
    sy = cam.cy + ox * sr + oy * cr;
  }
  return { x: sx, y: sy, depth, scale: cam.focal / depth };
}

function fogMix(rgb, depth) {
  const t = clamp((depth - 900) / 4300, 0, 0.88);
  const fog = [86, 62, 112];
  return `rgb(${Math.round(lerp(rgb[0], fog[0], t))},${Math.round(lerp(rgb[1], fog[1], t))},${Math.round(lerp(rgb[2], fog[2], t))})`;
}

// ---- terrain mesh, built once -------------------------------------------
let mesh = null;
function buildTerrainMesh() {
  const step = 115;
  const xs = [], zs = [];
  for (let x = WORLD.minX; x <= WORLD.maxX; x += step) xs.push(x);
  for (let z = WORLD.minZ; z <= WORLD.maxZ; z += step) zs.push(z);
  const verts = [];
  for (const z of zs) for (const x of xs) verts.push({ x, z, y: terrainHeight(x, z) });
  const quads = [];
  const nx = xs.length;
  for (let j = 0; j < zs.length - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
      const cy = (verts[a].y + verts[b].y + verts[c].y + verts[d].y) / 4;
      quads.push({ idx: [a, b, d, c], cx, cy, cz, rgb: terrainColor(cx, cy, cz, verts[a].y, verts[d].y) });
    }
  }
  return { verts, quads };
}

function terrainColor(x, y, z, y0, y1) {
  const d = Math.abs(x - riverCenterX(z));
  const slope = clamp(Math.abs(y1 - y0) / 90, 0, 1);
  const band = 0.5 + 0.5 * Math.sin(y * 0.055 + Math.sin(z * 0.002) * 2);
  let rgb;
  if ((d < 175 || z > 7380 || z < -280) && y < 20) rgb = [26, 92, 110];                       // river water
  else if (d < 232 && y < 34) rgb = [150, 118, 82];                 // sandy bank
  else if (y > 520) rgb = [112, 96, 142];                           // high purple range
  else if (y > 300) rgb = [128 + band * 44, 82 + band * 26, 74];    // banded canyon rock
  else if (y > 150) rgb = [104 + band * 30, 84, 62];                // scrub slopes
  else rgb = [52, 92, 62];                                          // pine valley floor
  const shade = 1 - slope * 0.34 + clamp((y - 200) / 1400, 0, 0.22);
  return rgb.map((v) => clamp(Math.round(v * shade), 0, 255));
}

export function drawSky(ctx, cam, time) {
  const { width: w, height: h } = cam;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#171238'); g.addColorStop(0.34, '#35245e');
  g.addColorStop(0.55, '#7a3d6e'); g.addColorStop(0.68, '#d96f4e');
  g.addColorStop(0.76, '#f2a65a'); g.addColorStop(1, '#3a2b52');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // Low sun glow to the west, drifting with heading.
  const sunX = w * 0.5 - Math.sin(cam.heading + 1.35) * w * 0.55;
  const sunY = h * 0.70 + cam.pitch * h * 0.5;
  const sg = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, w * 0.42);
  sg.addColorStop(0, 'rgba(255,196,110,0.85)'); sg.addColorStop(0.25, 'rgba(255,140,80,0.35)');
  sg.addColorStop(1, 'rgba(255,120,80,0)');
  ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath(); ctx.arc(sunX, sunY, h * 0.035, 0, 6.29); ctx.fill();
  // Moon opposite the sunset.
  const moonX = w * 0.5 - Math.sin(cam.heading - 2.2) * w * 0.6;
  const moonY = h * 0.16 + cam.pitch * h * 0.4;
  ctx.fillStyle = 'rgba(240,238,255,0.95)';
  ctx.beginPath(); ctx.arc(moonX, moonY, h * 0.028, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(53,36,94,0.55)';
  ctx.beginPath(); ctx.arc(moonX - h * 0.012, moonY - h * 0.006, h * 0.024, 0, 6.29); ctx.fill();
  // Distant range silhouettes so the horizon never ends in empty sky.
  for (const [base, amp, color, par] of [[0.66, 0.10, 'rgba(74,52,104,0.75)', 0.6], [0.71, 0.08, 'rgba(56,40,86,0.9)', 1.0]]) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 32) {
      const u = (x / w) * 9 + cam.heading * par * 3;
      const y = h * base - (Math.sin(u * 1.7) * 0.5 + Math.sin(u * 4.3 + 1.2) * 0.3 + 0.8) * h * amp + cam.pitch * h * 0.5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  }
}

export function drawStarsAndClouds(ctx, cam, world, time) {
  const { width: w, height: h } = cam;
  for (const s of world.stars) {
    let rel = s.a - cam.heading;
    while (rel > Math.PI) rel -= 6.283; while (rel < -Math.PI) rel += 6.283;
    if (Math.abs(rel) > 1.15) continue;
    const x = w / 2 + rel * w * 0.62;
    const y = h * (0.52 - s.e * 0.52) + cam.pitch * h * 0.5;
    const tw = 0.45 + 0.4 * Math.sin(time * 2 + s.tw);
    ctx.fillStyle = `rgba(255,250,235,${tw})`;
    ctx.fillRect(x, y, s.r, s.r);
  }
  for (const c of world.clouds) {
    const p = project(cam, c.x, c.y, c.z);
    if (!p || p.depth > 9000) continue;
    const cw = c.w * p.scale * 0.5, chh = cw * 0.16;
    ctx.fillStyle = c.tone > 0.5 ? 'rgba(255,170,150,0.11)' : 'rgba(130,100,175,0.13)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(p.x + (i - 1.5) * cw * 0.34, p.y + Math.sin(i * 2.1) * chh * 0.4, cw * (0.34 - i * 0.04), chh, 0, 0, 6.29);
      ctx.fill();
    }
  }
}

export function drawTerrain(ctx, cam) {
  if (!mesh) mesh = buildTerrainMesh();
  const projected = new Array(mesh.verts.length);
  for (let i = 0; i < mesh.verts.length; i++) {
    const v = mesh.verts[i];
    projected[i] = project(cam, v.x, v.y, v.z);
  }
  const visible = [];
  for (const q of mesh.quads) {
    const dx = q.cx - cam.x, dz = q.cz - cam.z;
    const depth = dx * Math.sin(cam.heading) + dz * Math.cos(cam.heading);
    if (depth < -160 || depth > 5600) continue;
    if (Math.abs(dx) > 5600 || Math.abs(dz) > 5600) continue;
    visible.push({ q, depth });
  }
  visible.sort((a, b) => b.depth - a.depth);
  for (const { q, depth } of visible) {
    const pts = q.idx.map((i) => projected[i]);
    if (pts.some((p) => !p)) continue;
    ctx.fillStyle = fogMix(q.rgb, Math.max(0, depth));
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.2; ctx.stroke();
    // Sunset glints on the river surface.
    if (q.rgb[0] === 26 && depth < 2600 && Math.abs(Math.sin(q.cx * 0.37 + q.cz * 0.91)) > 0.86) {
      ctx.fillStyle = 'rgba(255,180,110,0.20)';
      const mx = (pts[0].x + pts[2].x) / 2, my = (pts[0].y + pts[2].y) / 2;
      ctx.fillRect(mx - 14, my, 28, 2);
    }
  }
}

function drawBox(ctx, cam, b, time) {
  const hw = b.w / 2, hd = b.d / 2;
  const base = Math.max(terrainHeight(b.x, b.z), 8);
  const corners = [
    [b.x - hw, b.z - hd], [b.x + hw, b.z - hd], [b.x + hw, b.z + hd], [b.x - hw, b.z + hd],
  ];
  const top = corners.map(([x, z]) => project(cam, x, base + b.h, z));
  const bot = corners.map(([x, z]) => project(cam, x, base, z));
  if (top.some((p) => !p) || bot.some((p) => !p)) return;
  const warm = [[196, 150, 108], [170, 118, 96], [214, 176, 132], [150, 128, 140]][Math.floor(b.tone * 4) % 4];
  // Two visible walls, shaded differently, then a pitched roof.
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const shade = i % 2 === 0 ? 0.82 : 0.58;
    ctx.fillStyle = fogMix(warm.map((v) => Math.round(v * shade)), top[i].depth);
    ctx.beginPath();
    ctx.moveTo(bot[i].x, bot[i].y); ctx.lineTo(bot[j].x, bot[j].y);
    ctx.lineTo(top[j].x, top[j].y); ctx.lineTo(top[i].x, top[i].y);
    ctx.closePath(); ctx.fill();
  }
  const roofRgb = b.roof > 0.5 ? [122, 58, 62] : [74, 62, 96];
  ctx.fillStyle = fogMix(roofRgb, top[0].depth);
  ctx.beginPath();
  ctx.moveTo(top[0].x, top[0].y); ctx.lineTo(top[1].x, top[1].y);
  ctx.lineTo(top[2].x, top[2].y); ctx.lineTo(top[3].x, top[3].y);
  ctx.closePath(); ctx.fill();
  // Lit windows: a seeded grid, most glowing amber at dusk.
  if (top[0].depth < 2400) {
    const cols = Math.max(2, Math.floor(b.w / 16)), rows = Math.max(2, Math.floor(b.h / 18));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const lit = Math.sin(b.seed * 13 + r * 7.3 + c * 3.1) > -0.25;
      if (!lit) continue;
      const t = (c + 0.5) / cols, s = (r + 0.5) / rows;
      const x = lerp(lerp(bot[3].x, bot[2].x, t), lerp(top[3].x, top[2].x, t), s);
      const y = lerp(lerp(bot[3].y, bot[2].y, t), lerp(top[3].y, top[2].y, t), s);
      const size = clamp(120 / top[0].depth, 1, 4.5);
      ctx.fillStyle = 'rgba(255,196,96,0.92)';
      ctx.fillRect(x - size / 2, y - size / 2, size, size * 1.25);
    }
  }
  if (b.tower) {
    const p = project(cam, b.x, base + b.h + 26, b.z);
    if (p) {
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(900 / p.depth, 3, 13), 0, 6.29); ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,30,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
}

export function drawObjects(ctx, cam, world, time) {
  const items = [];
  for (const b of world.buildings) items.push({ kind: 'building', z: b.z, x: b.x, obj: b });
  for (const t of world.trees) items.push({ kind: 'tree', z: t.z, x: t.x, obj: t });
  for (const l of world.lanterns) items.push({ kind: 'lantern', z: l.z, x: l.x, obj: l });
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  for (const it of items) it.depth = (it.x - cam.x) * sh + (it.z - cam.z) * ch;
  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) {
    if (it.depth < 10 || it.depth > 3400) continue;
    if (it.kind === 'building') drawBox(ctx, cam, it.obj, time);
    else if (it.kind === 'tree') drawTree(ctx, cam, it.obj);
    else drawLantern(ctx, cam, it.obj, time);
  }
  drawBridgesAndPiers(ctx, cam, world, time);
}

function drawTree(ctx, cam, t) {
  const base = project(cam, t.x, t.y, t.z);
  const tip = project(cam, t.x, t.y + t.s * 1.9, t.z);
  if (!base || !tip) return;
  const w = t.s * base.scale * 0.55;
  if (w < 0.7) return;
  ctx.fillStyle = fogMix(t.tone > 0.5 ? [30, 74, 48] : [24, 60, 44], base.depth);
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(base.x - w, base.y); ctx.lineTo(base.x + w, base.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = fogMix([38, 88, 54], base.depth);
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y + (base.y - tip.y) * 0.42);
  ctx.lineTo(base.x - w * 0.72, base.y - (base.y - tip.y) * 0.34);
  ctx.lineTo(base.x + w * 0.72, base.y - (base.y - tip.y) * 0.34);
  ctx.closePath(); ctx.fill();
}

function drawLantern(ctx, cam, l, time) {
  const p = project(cam, l.x, l.y, l.z);
  if (!p) return;
  const flicker = 0.82 + 0.18 * Math.sin(time * 5 + l.phase);
  const r = clamp((l.buoy ? 1500 : 1050) / p.depth, 1.2, l.buoy ? 9 : 6.5) * flicker;
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.2);
  glow.addColorStop(0, 'rgba(255,205,110,0.85)');
  glow.addColorStop(0.35, 'rgba(255,160,70,0.30)');
  glow.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 4.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffe6b0';
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, 6.29); ctx.fill();
  if (!l.buoy && p.depth < 1500) { // post
    const foot = project(cam, l.x, l.y - 16, l.z);
    if (foot) { ctx.strokeStyle = 'rgba(40,30,34,0.85)'; ctx.lineWidth = Math.max(1, 260 / p.depth); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(foot.x, foot.y); ctx.stroke(); }
  }
  if (l.buoy) { // reflection streak on the landing lane
    ctx.fillStyle = 'rgba(255,180,90,0.35)';
    ctx.fillRect(p.x - r * 0.4, p.y + r, r * 0.8, r * 2.6);
  }
}

function quad(ctx, cam, pts, fill) {
  const ps = pts.map(([x, y, z]) => project(cam, x, y, z));
  if (ps.some((p) => !p)) return;
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.moveTo(ps[0].x, ps[0].y);
  for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i].x, ps[i].y);
  ctx.closePath(); ctx.fill();
}

function drawBridgesAndPiers(ctx, cam, world, time) {
  for (const br of world.bridges) {
    const cx = riverCenterX(br.z);
    quad(ctx, cam, [[cx - 330, 52, br.z - 26], [cx + 330, 52, br.z - 26], [cx + 330, 52, br.z + 26], [cx - 330, 52, br.z + 26]], '#5d4a52');
    quad(ctx, cam, [[cx - 330, 40, br.z - 26], [cx + 330, 40, br.z - 26], [cx + 330, 52, br.z - 26], [cx - 330, 52, br.z - 26]], '#46363f');
    for (const off of [-190, 0, 190]) {
      quad(ctx, cam, [[cx + off - 16, 4, br.z - 18], [cx + off + 16, 4, br.z - 18], [cx + off + 16, 44, br.z - 18], [cx + off - 16, 44, br.z - 18]], '#3d3038');
    }
    for (let off = -300; off <= 300; off += 75) {
      drawLantern(ctx, cam, { x: cx + off, y: 74, z: br.z, phase: off * 0.1 }, time);
    }
  }
  for (const pier of world.piers) {
    const cx = riverCenterX(pier.z) + pier.side * 200;
    quad(ctx, cam, [[cx - 90, 14, pier.z - 22], [cx + 90, 14, pier.z - 22], [cx + 90, 14, pier.z + 22], [cx - 90, 14, pier.z + 22]], '#6b4c36');
    // Moored boat with a mast lantern.
    const bx = riverCenterX(pier.z) + pier.side * 120;
    quad(ctx, cam, [[bx - 34, 10, pier.z + 60], [bx + 34, 10, pier.z + 60], [bx + 20, 10, pier.z + 128], [bx - 20, 10, pier.z + 128]], '#7a3f3a');
    drawLantern(ctx, cam, { x: bx, y: 52, z: pier.z + 92, phase: 2 }, time);
  }
}

export function drawRings(ctx, cam, world, flight, time) {
  const sorted = [...world.rings].sort((a, b) => b.z - a.z);
  for (const ring of sorted) {
    const isNext = ring.index === flight.ringIndex;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const p = project(cam, ring.x + Math.cos(a) * ring.radius, ring.y + Math.sin(a) * ring.radius, ring.z);
      if (!p) { pts.length = 0; break; }
      pts.push(p);
    }
    if (!pts.length) continue;
    const depth = pts[0].depth;
    if (depth > 5200) continue;
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(time * 4) : 1;
    if (ring.passed) continue;
    const ahead = ring.index - flight.ringIndex;
    if (ahead > 2) continue;
    ctx.strokeStyle = isNext ? `rgba(255,196,80,${0.95 * pulse})` : 'rgba(90,220,215,0.28)';
    ctx.lineWidth = clamp(5200 / depth, 2, 13) * (isNext ? 1.25 : 1);
    ctx.shadowColor = isNext ? 'rgba(255,170,60,0.9)' : 'transparent';
    ctx.shadowBlur = isNext ? 22 : 0;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Small lanterns studded around the ring.
    for (let i = 0; i < 12; i++) {
      const p = pts[Math.floor(i * 40 / 12)];
      const r = clamp(1500 / depth, 1.4, 7);
      ctx.fillStyle = isNext ? '#ffe2a0' : 'rgba(180,245,240,0.45)';
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29); ctx.fill();
    }
    if (isNext && depth < 3000) {
      const c = project(cam, ring.x, ring.y + ring.radius + 34, ring.z);
      if (c) {
        ctx.fillStyle = 'rgba(20,14,40,0.72)';
        const label = `RING ${ring.index + 1}`;
        ctx.font = `700 ${clamp(9000 / depth, 11, 22)}px system-ui, sans-serif`;
        const tw = ctx.measureText(label).width;
        ctx.fillRect(c.x - tw / 2 - 8 + 54, c.y - 14, tw + 16, 24);
        ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center';
        ctx.fillText(label, c.x + 54, c.y + 3);
      }
    }
  }
}

// ---- the aircraft ---------------------------------------------------------
export function drawAircraftChase(ctx, flight, time, w, h, vista) {
  const s = (vista ? h * 0.30 : h * 0.44) / 300; // unit scale
  const cx = w / 2, cy = h * (vista ? 0.60 : 0.64) + Math.sin(time * 1.7) * 3;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(flight.roll * 0.86);
  ctx.scale(s, s);
  // Exhaust puffs and spray.
  if (flight.spray > 0) {
    ctx.fillStyle = 'rgba(220,245,255,0.55)';
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.28 + time * 3;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 120, 92 + Math.sin(a) * 16, 7 + (i % 5), 0, 6.29); ctx.fill();
    }
  }
  // Floats and struts.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#2c3444'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(side * 34, 42); ctx.lineTo(side * 74, 92); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 10, 58); ctx.lineTo(side * 74, 92); ctx.stroke();
    const fg = ctx.createLinearGradient(0, 82, 0, 112);
    fg.addColorStop(0, '#f4e3c2'); fg.addColorStop(1, '#b06a3c');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.ellipse(side * 78, 98, 58, 13, side * 0.05, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#8a4f2c'; ctx.fillRect(side * 78 - 58, 104, 116, 5);
  }
  // Main wing (high wing, slight dihedral), cream with teal tips.
  for (const side of [-1, 1]) {
    const wg = ctx.createLinearGradient(side * 20, 0, side * 215, 0);
    wg.addColorStop(0, '#f7ead0'); wg.addColorStop(0.78, '#ecd9ae'); wg.addColorStop(1, '#177e7a');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(side * 16, -34); ctx.lineTo(side * 212, -58);
    ctx.lineTo(side * 218, -38); ctx.lineTo(side * 20, -8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,30,0.45)'; ctx.lineWidth = 2; ctx.stroke();
    // Aileron hinge lines and ribs.
    ctx.strokeStyle = 'rgba(120,90,50,0.35)';
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(side * (30 + i * 32), -36 - i * 4); ctx.lineTo(side * (32 + i * 32), -12 - i * 4);
      ctx.stroke();
    }
    // Glowing lantern cargo pod under each wing.
    const podX = side * 128, podY = -2;
    const glow = ctx.createRadialGradient(podX, podY, 2, podX, podY, 46);
    glow.addColorStop(0, 'rgba(255,205,110,0.9)'); glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(podX, podY, 46, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffca6a';
    ctx.beginPath(); ctx.ellipse(podX, podY, 15, 19, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#8a4f2c'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(podX, podY, 15, 19, 0, 0, 6.29); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(podX - 15, podY); ctx.lineTo(podX + 15, podY); ctx.stroke();
    // Navigation light.
    ctx.fillStyle = side < 0 ? '#ff4a4a' : '#3aff7a';
    ctx.beginPath(); ctx.arc(side * 214, -48, 6, 0, 6.29); ctx.fill();
  }
  // Fuselage from behind: rounded tail cone, teal cheatline, cabin glass.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#c9a877'); body.addColorStop(0.32, '#f7ead0');
  body.addColorStop(0.55, '#fff6df'); body.addColorStop(1, '#b98f5e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.bezierCurveTo(40, -58, 48, -6, 34, 44);
  ctx.bezierCurveTo(24, 76, -24, 76, -34, 44);
  ctx.bezierCurveTo(-48, -6, -40, -58, 0, -62);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,30,0.5)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.bezierCurveTo(40, -58, 48, -6, 34, 44);
  ctx.bezierCurveTo(24, 76, -24, 76, -34, 44);
  ctx.bezierCurveTo(-48, -6, -40, -58, 0, -62);
  ctx.clip();
  ctx.fillStyle = '#177e7a'; ctx.fillRect(-50, 18, 100, 13);
  ctx.fillStyle = '#e4572e'; ctx.fillRect(-50, 31, 100, 6);
  ctx.restore();
  // Cabin windows glowing warm, set into the upper fuselage.
  for (const side of [-1, 1]) {
    ctx.save(); ctx.translate(side * 22, -30); ctx.rotate(side * 0.16);
    ctx.fillStyle = 'rgba(255,205,120,0.95)';
    ctx.beginPath(); ctx.roundRect(-11, -14, 22, 28, 9); ctx.fill();
    ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(90,60,40,0.55)'; ctx.fillRect(-2, -14, 3, 28);
    ctx.restore();
  }
  // Tail fin with lantern emblem and horizontal stabiliser.
  ctx.fillStyle = '#177e7a';
  ctx.beginPath();
  ctx.moveTo(-7, -44); ctx.lineTo(0, -118); ctx.lineTo(16, -112); ctx.lineTo(13, -40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffca6a';
  ctx.beginPath(); ctx.arc(3, -86, 11, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a4f2c'; ctx.lineWidth = 2; ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ecd9ae';
    ctx.beginPath();
    ctx.moveTo(side * 8, 52); ctx.lineTo(side * 86, 38); ctx.lineTo(side * 88, 52); ctx.lineTo(side * 10, 66);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,30,0.4)'; ctx.stroke();
  }
  // Propeller blur peeking around the nose, plus blinking beacon.
  ctx.strokeStyle = 'rgba(240,230,210,0.35)'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.ellipse(0, -58, 62, 62, flight.propAngle * 0.2, 0, 6.29); ctx.stroke();
  if (Math.sin(time * 6) > 0.2) {
    ctx.fillStyle = '#ff5252';
    ctx.beginPath(); ctx.arc(3, -120, 5.5, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

export function drawCockpit(ctx, flight, time, w, h) {
  const panelY = h * 0.66;
  // Nose cowling and spinning propeller arc.
  ctx.save();
  ctx.translate(w / 2, panelY + 6);
  ctx.strokeStyle = 'rgba(245,235,215,0.30)'; ctx.lineWidth = h * 0.02;
  ctx.beginPath(); ctx.arc(0, -h * 0.05, h * 0.24, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.rotate(Math.sin(flight.propAngle) * 0.12);
  ctx.fillStyle = 'rgba(60,44,34,0.85)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.15, h * 0.013, h * 0.10, 0.5, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -h * 0.15, h * 0.013, h * 0.10, 0.5 + Math.PI, 0, 6.29); ctx.fill();
  ctx.restore();
  const nose = ctx.createLinearGradient(0, panelY - h * 0.1, 0, panelY + h * 0.05);
  nose.addColorStop(0, '#f7ead0'); nose.addColorStop(1, '#c9a877');
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(w * 0.40, panelY + 4); ctx.quadraticCurveTo(w / 2, panelY - h * 0.13, w * 0.60, panelY + 4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#177e7a'; ctx.fillRect(w * 0.465, panelY - h * 0.045, w * 0.07, 5);
  // Windshield pillars.
  ctx.fillStyle = '#241d33';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + side * w * 0.30, panelY + 8);
    ctx.lineTo(w / 2 + side * w * 0.50, h * 0.06);
    ctx.lineTo(w / 2 + side * w * 0.545, h * 0.06);
    ctx.lineTo(w / 2 + side * w * 0.36, panelY + 8);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillRect(w * 0.4975, h * 0.04, w * 0.005, panelY - h * 0.04);
  // Instrument panel: dark leather, brass trim, rivets.
  const pg = ctx.createLinearGradient(0, panelY, 0, h);
  pg.addColorStop(0, '#2e2742'); pg.addColorStop(1, '#171226');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, panelY + h * 0.05);
  ctx.quadraticCurveTo(w / 2, panelY - h * 0.055, w, panelY + h * 0.05);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9a35c'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, panelY + h * 0.05);
  ctx.quadraticCurveTo(w / 2, panelY - h * 0.055, w, panelY + h * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#c9a35c';
  for (let i = 0; i <= 18; i++) {
    const x = (i / 18) * w;
    const y = panelY + h * 0.05 - Math.sin((i / 18) * Math.PI) * h * 0.045 + 12;
    ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.29); ctx.fill();
  }
  // Gauges.
  const gy = panelY + h * 0.155, gr = h * 0.085;
  const knots = flight.speed * 1.944, feet = flight.y * 3.281;
  const headingDeg = ((flight.heading * 180 / Math.PI) % 360 + 360) % 360;
  drawGauge(ctx, w * 0.20, gy, gr, 'AIRSPEED', 'kt', knots / 220, Math.round(knots));
  drawAttitude(ctx, w * 0.38, gy, gr, flight);
  drawGauge(ctx, w * 0.56, gy, gr, 'ALTITUDE', 'ft', (feet % 1000) / 1000, Math.round(feet));
  drawGauge(ctx, w * 0.72, gy, gr * 0.88, 'HEADING', 'deg', headingDeg / 360, Math.round(headingDeg));
  drawGauge(ctx, w * 0.86, gy, gr * 0.88, 'FUEL', '%', flight.fuel / 100, Math.round(flight.fuel));
  // Throttle quadrant and yoke.
  ctx.fillStyle = '#0f0b1e';
  ctx.fillRect(w * 0.055, gy - gr * 0.8, 26, gr * 1.7);
  ctx.fillStyle = '#e4572e';
  const ty = gy + gr * 0.75 - flight.throttle * gr * 1.5;
  ctx.fillRect(w * 0.055 - 7, ty, 40, 13);
  ctx.fillStyle = '#ffd98a'; ctx.font = `700 ${Math.max(11, h * 0.018)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText('THR', w * 0.055 + 13, gy + gr * 1.15);
  ctx.save();
  ctx.translate(w * 0.47, h * 0.97); ctx.rotate(flight.roll * 0.7);
  ctx.strokeStyle = '#0f0b1e'; ctx.lineWidth = h * 0.022; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w * 0.075, 0); ctx.quadraticCurveTo(0, -h * 0.045, w * 0.075, 0); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#c9a35c';
  ctx.font = `700 ${Math.max(12, h * 0.02)}px Georgia, serif`;
  ctx.fillText('LANTERN COURIER', w * 0.63, h * 0.965);
}

function drawGauge(ctx, x, y, r, label, unit, frac, value) {
  ctx.fillStyle = '#0d0a1a';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#c9a35c'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,230,180,0.75)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); ctx.stroke();
  ctx.fillStyle = '#ffe6b0';
  ctx.beginPath(); ctx.arc(x, y, r * 0.1, 0, 6.29); ctx.fill();
  ctx.font = `700 ${Math.max(10, r * 0.24)}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(String(value), x, y + r * 0.52);
  ctx.fillStyle = 'rgba(255,230,180,0.8)';
  ctx.font = `600 ${Math.max(8, r * 0.17)}px system-ui, sans-serif`;
  ctx.fillText(`${label} ${unit}`, x, y - r * 0.42);
}

function drawAttitude(ctx, x, y, r, flight) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-flight.roll);
  const off = clamp(flight.pitch, -0.5, 0.5) * r * 1.1;
  ctx.fillStyle = '#3d6ea8'; ctx.fillRect(-r * 1.4, -r * 1.4 + off, r * 2.8, r * 1.4);
  ctx.fillStyle = '#7a5230'; ctx.fillRect(-r * 1.4, off, r * 2.8, r * 1.4);
  ctx.fillStyle = '#fff'; ctx.fillRect(-r * 1.4, off - 1.5, r * 2.8, 3);
  ctx.restore();
  ctx.strokeStyle = '#c9a35c'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.stroke();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,230,180,0.9)';
  ctx.font = `600 ${Math.max(8, r * 0.17)}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y - r * 0.62);
}
