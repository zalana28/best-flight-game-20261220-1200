// Flight model for the Lantern Courier seaplane: throttle, banked turns,
// climb and dive trading speed for height, stall, fuel, hull damage,
// ring scoring and water landings. Units are metres and metres/second;
// the HUD converts to knots and feet.

import { terrainHeight, isWater, riverCenterX, LANDING_LANE, laneCenterX, WORLD } from './world.js';

export const STALL_SPEED = 27;

export function createFlight() {
  return {
    x: riverCenterX(-260), y: 215, z: -260,
    heading: 0.04, pitch: 0.02, roll: 0,
    speed: 58, throttle: 0.66, vy: 0,
    fuel: 100, hull: 100, score: 0,
    ringIndex: 0, time: 0, state: 'title', // title|flying|paused|crashed|finished|landed
    message: '', messageUntil: 0, lastAccuracy: 0,
    propAngle: 0, spray: 0, shake: 0, landedAt: 0, splashTimer: 0,
  };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// controls: { rollInput -1..1, pitchInput -1..1 (positive = nose up),
//             throttleDelta, boost }
export function updateFlight(f, world, controls, dt) {
  if (f.state !== 'flying') return;
  f.time += dt;
  f.propAngle += dt * (6 + f.throttle * 46);

  // Throttle and engine: thrust against drag, gravity along the flight path.
  f.throttle = clamp(f.throttle + controls.throttleDelta * dt, 0, 1);
  if (f.fuel <= 0) f.throttle = 0;
  const thrust = f.throttle * 15.5 + (controls.boost && f.fuel > 0 ? 5.5 : 0);
  const drag = 0.0038 * f.speed * f.speed + Math.abs(f.roll) * 1.6;
  f.speed += (thrust - drag - Math.sin(f.pitch) * 9.4) * dt;
  f.speed = clamp(f.speed, 8, 118);
  f.fuel = Math.max(0, f.fuel - dt * (0.32 + f.throttle * 1.05 + (controls.boost ? 0.9 : 0)));

  // Roll banks the aircraft; bank is what turns it. Pitch is traded
  // against speed, and a slow nose-high aircraft stalls and drops.
  const authority = clamp(f.speed / 46, 0.35, 1.25);
  const targetRoll = controls.rollInput * 1.02;
  f.roll += (targetRoll - f.roll) * Math.min(1, dt * 3.4);
  f.heading += Math.sin(f.roll) * authority * dt * 0.58 * (48 / Math.max(34, f.speed));
  const stalled = f.speed < STALL_SPEED;
  const targetPitch = controls.pitchInput * 0.46 - (stalled ? 0.34 : 0);
  f.pitch += (targetPitch - f.pitch) * Math.min(1, dt * 2.6);
  f.stalled = stalled;

  const climb = Math.sin(f.pitch) * f.speed - (stalled ? 9 : 0) - Math.abs(f.roll) * 2.2;
  f.vy += (climb - f.vy) * Math.min(1, dt * 2.2);
  const groundSpeed = Math.cos(f.pitch) * f.speed;
  f.x += Math.sin(f.heading) * groundSpeed * dt;
  f.z += Math.cos(f.heading) * groundSpeed * dt;
  f.y += f.vy * dt;
  f.y = Math.min(f.y, WORLD.ceiling);
  f.x = clamp(f.x, WORLD.minX + 60, WORLD.maxX - 60);
  f.z = clamp(f.z, WORLD.minZ + 40, WORLD.maxZ - 40);
  f.shake = Math.max(0, f.shake - dt * 2.4);
  f.spray = Math.max(0, f.spray - dt);

  checkRing(f, world);
  checkGroundContact(f, world);
}

function checkRing(f, world) {
  const ring = world.rings[f.ringIndex];
  if (!ring) return;
  const dx = f.x - ring.x, dy = f.y - ring.y, dz = f.z - ring.z;
  const dist = Math.hypot(dx, dy, dz);
  const crossed = Math.abs(dz) < Math.max(14, f.speed * 0.24) && Math.hypot(dx, dy) < ring.radius;
  if (dist < ring.radius * 0.92 || crossed) {
    const off = Math.hypot(dx, dy) / ring.radius;
    ring.passed = true;
    ring.accuracy = Math.max(0, 1 - off);
    f.lastAccuracy = ring.accuracy;
    const points = Math.round(400 + ring.accuracy * 600);
    f.score += points;
    f.ringIndex += 1;
    f.message = ring.accuracy > 0.82 ? `Dead centre! +${points}` : `Lantern ring ${f.ringIndex} of ${world.rings.length}  +${points}`;
    f.messageUntil = f.time + 2.6;
    f.ringFlash = 1;
    if (f.ringIndex >= world.rings.length) {
      f.message = 'All lanterns lit — land on the buoy lane ahead';
      f.messageUntil = f.time + 4;
    }
    return 'ring';
  }
  return null;
}

function checkGroundContact(f, world) {
  const ground = Math.max(terrainHeight(f.x, f.z), isWater(f.x, f.z) ? WORLD.waterY : 0);
  f.agl = f.y - ground;
  if (f.y > ground + 7) return;
  const onWater = isWater(f.x, f.z);
  const gentle = Math.abs(f.vy) < 7 && Math.abs(f.roll) < 0.34 && f.pitch > -0.16 && f.pitch < 0.3;
  if (onWater && gentle && f.speed < 62) {
    f.y = WORLD.waterY + 6;
    f.spray = 1;
    if (f.ringIndex >= world.rings.length &&
        f.z > LANDING_LANE.z0 - 60 && f.z < LANDING_LANE.z1 + 120 &&
        Math.abs(f.x - laneCenterX(f.z)) < LANDING_LANE.halfWidth + 40) {
      f.state = 'finished';
      f.landedAt = f.time;
      const fuelBonus = Math.round(f.fuel * 8);
      const hullBonus = Math.round(f.hull * 6);
      f.score += 1200 + fuelBonus + hullBonus;
      f.message = `Delivered! Fuel bonus ${fuelBonus}, hull bonus ${hullBonus}`;
    } else if (f.speed < 24) {
      f.state = 'landed';
      f.message = 'Down on the water. Press Enter to take off again.';
    } else {
      // Skimming the river: drag slows the floats, spray flies.
      f.speed = Math.max(18, f.speed - 26 * 0.016 * 8);
      f.hull = Math.max(0, f.hull - 0.12);
      f.vy = Math.max(f.vy, 1.5);
      f.y = WORLD.waterY + 9;
    }
    return;
  }
  // Hard contact with rock, bank or rough water.
  const impact = Math.abs(f.vy) + f.speed * 0.22 + Math.abs(f.roll) * 22;
  f.hull -= impact;
  f.shake = 1;
  if (f.hull <= 0 || impact > 34) {
    f.hull = Math.max(0, f.hull);
    f.state = 'crashed';
    f.message = onWater ? 'The floats dug in and she flipped.' : 'Into the canyon wall.';
  } else {
    f.y = ground + 26;
    f.vy = Math.abs(f.vy) * 0.4 + 5;
    f.speed *= 0.72;
    f.message = 'Scraped the terrain — hull damaged!';
    f.messageUntil = f.time + 2.4;
  }
}

export function takeOffAgain(f) {
  f.state = 'flying';
  f.y = Math.max(f.y, 60);
  f.speed = Math.max(f.speed, 44);
  f.throttle = Math.max(f.throttle, 0.72);
  f.pitch = 0.14;
  f.message = 'Airborne again — mind the fuel.';
  f.messageUntil = f.time + 2.4;
}

export function nextObjective(f, world) {
  const ring = world.rings[f.ringIndex];
  if (ring) return { x: ring.x, y: ring.y, z: ring.z, label: `Ring ${f.ringIndex + 1}` };
  const z = (LANDING_LANE.z0 + LANDING_LANE.z1) / 2;
  return { x: laneCenterX(z), y: 20, z, label: 'Landing lane' };
}

export function bearingTo(f, target) {
  const want = Math.atan2(target.x - f.x, target.z - f.z);
  let rel = want - f.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return { relative: rel, distance: Math.hypot(target.x - f.x, target.y - f.y, target.z - f.z) };
}
