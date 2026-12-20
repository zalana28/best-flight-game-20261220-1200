// Heads-up display: compass tape, speed and altitude tapes, mission panel,
// minimap with the river route, objective arrow, warnings and overlays.

import { riverCenterX, WORLD } from './world.js';
import { nextObjective, bearingTo, STALL_SPEED } from './flight.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,12,36,0.66)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
}

export function drawHud(ctx, flight, world, w, h, view, muted) {
  const knots = Math.round(flight.speed * 1.944);
  const feet = Math.round(flight.y * 3.281);
  const headingDeg = ((flight.heading * 180 / Math.PI) % 360 + 360) % 360;
  drawCompassTape(ctx, headingDeg, w);
  drawTape(ctx, 26, h * 0.30, h * 0.40, knots, 20, 'KT', flight.speed < STALL_SPEED);
  drawTape(ctx, w - 86, h * 0.30, h * 0.40, feet, 200, 'FT', (flight.agl ?? 99) < 45);
  drawMissionPanel(ctx, flight, world, w);
  drawMinimap(ctx, flight, world, w, h);
  if (view !== 'cockpit') { drawAircraftBars(ctx, flight, h); drawObjectiveArrow(ctx, flight, world, w, h); }
  drawWarnings(ctx, flight, w, h);
  if (flight.message && flight.time < flight.messageUntil) {
    ctx.font = `700 ${Math.max(17, h * 0.032)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(flight.message).width;
    panel(ctx, w / 2 - tw / 2 - 18, h * 0.155, tw + 36, h * 0.058);
    ctx.fillStyle = '#ffe2a0';
    ctx.fillText(flight.message, w / 2, h * 0.155 + h * 0.04);
  }
  ctx.fillStyle = 'rgba(255,240,215,0.85)';
  ctx.font = `600 ${Math.max(11, h * 0.019)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(view === 'cockpit' ? 'COCKPIT  (C)' : 'CHASE  (C)', 26, h - 18);
  ctx.textAlign = 'right';
  ctx.fillText(muted ? 'SOUND OFF (M)' : 'SOUND ON (M)   PAUSE (P)   HELP (H)', w - 26, h - 18);
}

function drawCompassTape(ctx, headingDeg, w) {
  const tw = Math.min(520, w * 0.44), x0 = w / 2 - tw / 2, y = 18;
  panel(ctx, x0, y, tw, 46);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    const x = w / 2 + (deg - headingDeg > 180 ? deg - headingDeg - 360 : deg - headingDeg < -180 ? deg - headingDeg + 360 : deg - headingDeg) * (tw / 120);
    if (x < x0 + 8 || x > x0 + tw - 8) continue;
    ctx.strokeStyle = 'rgba(255,230,180,0.8)'; ctx.lineWidth = deg % 45 === 0 ? 2.5 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, y + 30); ctx.lineTo(x, y + (deg % 45 === 0 ? 18 : 24)); ctx.stroke();
    if (names[deg]) {
      ctx.fillStyle = deg === 0 ? '#ffb347' : '#ffe6b0';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(names[deg], x, y + 16);
    }
  }
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y + 46); ctx.lineTo(w / 2 + 8, y + 46); ctx.lineTo(w / 2, y + 34);
  ctx.closePath(); ctx.fill();
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, w / 2, y + 60);
}

function drawTape(ctx, x, y, height, value, step, unit, danger) {
  panel(ctx, x, y, 60, height);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, 60, height, 12); ctx.clip();
  ctx.textAlign = 'center';
  const base = Math.round(value / step) * step;
  for (let d = -4; d <= 4; d++) {
    const v = base + d * step;
    if (v < 0) continue;
    const yy = y + height / 2 - (v - value) / step * (height / 7);
    ctx.fillStyle = 'rgba(255,230,180,0.85)';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(String(v), x + 30, yy + 4);
    ctx.strokeStyle = 'rgba(255,230,180,0.5)';
    ctx.beginPath(); ctx.moveTo(x + 6, yy); ctx.lineTo(x + 16, yy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 44, yy); ctx.lineTo(x + 54, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = danger ? '#ff5252' : '#ffb347';
  ctx.beginPath(); ctx.roundRect(x + 4, y + height / 2 - 17, 52, 34, 7); ctx.fill();
  ctx.fillStyle = '#1c1430';
  ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(value), x + 30, y + height / 2 + 6);
  ctx.fillStyle = '#ffe6b0'; ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(unit, x + 30, y - 8);
}

function drawMissionPanel(ctx, flight, world, w) {
  panel(ctx, 22, 18, 252, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 17px Georgia, serif';
  ctx.fillText('LANTERN COURIER', 38, 44);
  ctx.fillStyle = '#fff3da'; ctx.font = '600 14.5px system-ui, sans-serif';
  const target = flight.ringIndex < world.rings.length
    ? `Ring ${flight.ringIndex + 1} of ${world.rings.length}` : 'Land on the buoy lane';
  ctx.fillText(target, 38, 68);
  const mins = Math.floor(flight.time / 60), secs = Math.floor(flight.time % 60);
  ctx.fillText(`Score ${flight.score}    ${mins}:${String(secs).padStart(2, '0')}`, 38, 92);
  // Ring pips.
  for (let i = 0; i < world.rings.length; i++) {
    ctx.fillStyle = i < flight.ringIndex ? '#7dffb0' : i === flight.ringIndex ? '#ffb347' : 'rgba(255,240,215,0.35)';
    ctx.beginPath(); ctx.arc(44 + i * 24, 110, 7, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(20,14,40,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
}

function drawMinimap(ctx, flight, world, w, h) {
  const r = Math.min(86, h * 0.13), cx = w - r - 26, cy = r + 26;
  ctx.fillStyle = 'rgba(16,12,36,0.66)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, 6.29); ctx.clip();
  const mapX = (x) => cx + (x / WORLD.maxX) * r * 0.92;
  const mapY = (z) => cy + r * 0.88 - ((z - WORLD.minZ) / (WORLD.maxZ - WORLD.minZ)) * r * 1.76;
  // River route.
  ctx.strokeStyle = 'rgba(90,200,215,0.9)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let z = WORLD.minZ; z <= WORLD.maxZ; z += 220) {
    const x = mapX(riverCenterX(z)), y = mapY(z);
    if (z === WORLD.minZ) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (const ring of world.rings) {
    ctx.fillStyle = ring.passed ? '#7dffb0' : ring.index === flight.ringIndex ? '#ffb347' : 'rgba(255,240,215,0.6)';
    ctx.beginPath(); ctx.arc(mapX(ring.x), mapY(ring.z), ring.index === flight.ringIndex ? 6 : 4, 0, 6.29); ctx.fill();
  }
  // Town blob and landing lane.
  ctx.fillStyle = 'rgba(255,180,90,0.85)';
  ctx.fillRect(mapX(riverCenterX(3560) + 480) - 5, mapY(3560) - 5, 10, 10);
  ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(mapX(riverCenterX(7400)), mapY(7400)); ctx.lineTo(mapX(riverCenterX(7900)), mapY(7900)); ctx.stroke();
  // Aircraft arrow.
  ctx.save();
  ctx.translate(mapX(flight.x), mapY(flight.z)); ctx.rotate(flight.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#ffe6b0'; ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - r + 15);
}

function drawAircraftBars(ctx, flight, h) {
  const x = 26, y = h - 118, bw = 196;
  panel(ctx, x - 8, y - 14, bw + 16, 92);
  const rows = [
    ['THROTTLE', flight.throttle, '#ffb347'],
    ['FUEL', flight.fuel / 100, flight.fuel < 22 ? '#ff5252' : '#7dd7ff'],
    ['HULL', flight.hull / 100, flight.hull < 35 ? '#ff5252' : '#7dffb0'],
  ];
  ctx.textAlign = 'left';
  rows.forEach(([label, frac, color], i) => {
    const yy = y + i * 28;
    ctx.fillStyle = '#ffe6b0'; ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.fillText(label, x, yy + 4);
    ctx.fillStyle = 'rgba(255,240,215,0.18)';
    ctx.beginPath(); ctx.roundRect(x + 74, yy - 7, bw - 74, 13, 6); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(x + 74, yy - 7, Math.max(4, (bw - 74) * clamp(frac, 0, 1)), 13, 6); ctx.fill();
  });
}

function drawObjectiveArrow(ctx, flight, world, w, h) {
  const target = nextObjective(flight, world);
  const { relative, distance } = bearingTo(flight, target);
  const cx = w / 2, cy = h * 0.90;
  panel(ctx, cx - 118, cy - 24, 236, 48);
  ctx.save();
  ctx.translate(cx - 82, cy); ctx.rotate(clamp(relative, -1.5, 1.5));
  ctx.fillStyle = Math.abs(relative) < 0.22 ? '#7dffb0' : '#ffb347';
  ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(10, 10); ctx.lineTo(0, 4); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff3da'; ctx.font = '700 15.5px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`${target.label}  ${Math.round(distance)} m`, cx - 58, cy + 5);
  // Centre flight-path marker.
  ctx.strokeStyle = 'rgba(255,240,200,0.85)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(w / 2, h * 0.46, 13, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 34, h * 0.46); ctx.lineTo(w / 2 - 16, h * 0.46);
  ctx.moveTo(w / 2 + 16, h * 0.46); ctx.lineTo(w / 2 + 34, h * 0.46);
  ctx.moveTo(w / 2, h * 0.46 - 26); ctx.lineTo(w / 2, h * 0.46 - 16);
  ctx.stroke();
}

function drawWarnings(ctx, flight, w, h) {
  const warnings = [];
  if (flight.stalled) warnings.push('STALL — nose down, add power');
  if ((flight.agl ?? 99) < 42 && flight.vy < -4) warnings.push('TERRAIN — pull up');
  if (flight.fuel < 18 && flight.fuel > 0) warnings.push('LOW FUEL');
  if (flight.fuel <= 0) warnings.push('ENGINE OUT — glide to water');
  warnings.forEach((text, i) => {
    if (Math.sin(flight.time * 7) < -0.35) return;
    ctx.font = `800 ${Math.max(15, h * 0.026)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(120,18,24,0.82)';
    ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2 - 16, h * 0.24 + i * 42, tw + 32, 34, 9); ctx.fill();
    ctx.fillStyle = '#ffe9e9';
    ctx.fillText(text, w / 2, h * 0.24 + i * 42 + 23);
  });
}

export function drawTitleOverlay(ctx, w, h, best) {
  ctx.fillStyle = 'rgba(14,10,34,0.42)'; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = `800 ${Math.min(76, w * 0.062)}px Georgia, serif`;
  ctx.shadowColor = 'rgba(255,150,60,0.65)'; ctx.shadowBlur = 26;
  ctx.fillText('LANTERN COURIER', w / 2, h * 0.24);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff3da';
  ctx.font = `600 ${Math.max(16, h * 0.027)}px system-ui, sans-serif`;
  ctx.fillText('Fly the dusk canyon, light every lantern ring, land on the buoy lane.', w / 2, h * 0.30);
  const bw = Math.min(640, w * 0.72), bx = w / 2 - bw / 2, by = h * 0.36;
  panel(ctx, bx, by, bw, h * 0.34);
  ctx.textAlign = 'left'; ctx.font = `600 ${Math.max(14, h * 0.023)}px system-ui, sans-serif`;
  const lines = [
    'A / D or mouse      bank and turn        W / S      throttle',
    'Arrow Up / Down     climb and dive        Shift      boost (burns fuel)',
    'C                   cockpit / chase       P pause    M mute    H help',
    '',
    'Centre each gold ring for up to 1,000 points. Watch fuel and hull:',
    'slow and nose-high stalls, canyon rock bites, gentle water is home.',
  ];
  lines.forEach((line, i) => {
    ctx.fillStyle = i < 3 ? '#ffe6b0' : '#fff3da';
    ctx.fillText(line, bx + 34, by + 42 + i * (h * 0.042));
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = `800 ${Math.max(19, h * 0.034)}px system-ui, sans-serif`;
  ctx.fillText('Press ENTER or click to fly', w / 2, h * 0.80);
  if (best > 0) {
    ctx.fillStyle = '#fff3da'; ctx.font = `600 ${Math.max(13, h * 0.021)}px system-ui, sans-serif`;
    ctx.fillText(`Best delivery: ${best} points`, w / 2, h * 0.85);
  }
}

export function drawEndOverlay(ctx, flight, world, w, h) {
  ctx.fillStyle = 'rgba(14,10,34,0.52)'; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  const won = flight.state === 'finished';
  ctx.fillStyle = won ? '#7dffb0' : '#ff8a7a';
  ctx.font = `800 ${Math.min(62, w * 0.052)}px Georgia, serif`;
  ctx.fillText(won ? 'DELIVERY COMPLETE' : 'DOWN IN THE CANYON', w / 2, h * 0.30);
  ctx.fillStyle = '#fff3da';
  ctx.font = `600 ${Math.max(16, h * 0.027)}px system-ui, sans-serif`;
  ctx.fillText(flight.message || '', w / 2, h * 0.37);
  const mins = Math.floor(flight.time / 60), secs = Math.floor(flight.time % 60);
  const rows = [
    `Lantern rings lit   ${flight.ringIndex} of ${world.rings.length}`,
    `Flight time         ${mins}:${String(secs).padStart(2, '0')}`,
    `Fuel remaining      ${Math.round(flight.fuel)}%`,
    `Hull remaining      ${Math.round(flight.hull)}%`,
    `FINAL SCORE         ${flight.score}`,
  ];
  const bw = Math.min(520, w * 0.66);
  panel(ctx, w / 2 - bw / 2, h * 0.42, bw, h * 0.30);
  ctx.textAlign = 'left';
  rows.forEach((row, i) => {
    ctx.fillStyle = i === rows.length - 1 ? '#ffd98a' : '#fff3da';
    ctx.font = `${i === rows.length - 1 ? '800' : '600'} ${Math.max(15, h * 0.026)}px system-ui, sans-serif`;
    ctx.fillText(row, w / 2 - bw / 2 + 42, h * 0.42 + 46 + i * h * 0.05);
  });
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffb347';
  ctx.font = `800 ${Math.max(17, h * 0.03)}px system-ui, sans-serif`;
  ctx.fillText('Press ENTER to fly again', w / 2, h * 0.82);
}

export function drawPauseOverlay(ctx, w, h) {
  ctx.fillStyle = 'rgba(14,10,34,0.5)'; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd98a';
  ctx.font = `800 ${Math.min(54, w * 0.046)}px Georgia, serif`;
  ctx.fillText('PAUSED', w / 2, h * 0.42);
  ctx.fillStyle = '#fff3da';
  ctx.font = `600 ${Math.max(15, h * 0.025)}px system-ui, sans-serif`;
  ctx.fillText('P or Esc to resume  ·  R to restart the delivery', w / 2, h * 0.50);
}
