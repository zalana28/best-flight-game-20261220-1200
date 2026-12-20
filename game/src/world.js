// Lantern Courier world: a seeded dusk river canyon with a town, bridges,
// pine slopes, a start lake and a lantern-lit landing lane. Pure data and
// height maths; rendering lives in render.js.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const WORLD = {
  minX: -2800, maxX: 2800, minZ: -700, maxZ: 8200,
  waterY: 6, ceiling: 1150,
};

export function riverCenterX(z) {
  return 430 * Math.sin(z * 0.00052) + 190 * Math.sin(z * 0.00131 + 1.7);
}

function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function ridgeNoise(x, z) {
  return (
    Math.sin(x * 0.0031 + z * 0.0017) * 46 +
    Math.sin(x * 0.0087 - z * 0.0052 + 2.1) * 24 +
    Math.sin((x + z) * 0.016 + 0.7) * 9 +
    Math.sin(x * 0.0012 - z * 0.0029) * 70
  );
}

// Terrain height in metres. The river carves a flat valley; ochre canyon
// walls and purple ranges rise on both sides, flattening at the two lakes.
export function terrainHeight(x, z) {
  const d = Math.abs(x - riverCenterX(z));
  const wall = smoothstep(300, 1550, d);
  const lakeAmt = smoothstep(500, -300, z) + smoothstep(6900, 7800, z);
  const lakeFlat = 1 - 0.82 * Math.min(1, lakeAmt) * (1 - smoothstep(650, 1450, d));
  let h = 4 + wall * wall * 560 + wall * ridgeNoise(x, z);
  h += smoothstep(1900, 2800, Math.abs(x)) * 340;
  h += (1 - wall) * 14 * Math.sin(z * 0.004 + x * 0.002);
  if (d < 195) h = Math.min(h, 2 + d * 0.05); // river bed and banks
  return Math.max(0, h * Math.max(0.12, lakeFlat) + (d < 195 ? 0 : 6));
}

export function isWater(x, z) {
  return Math.abs(x - riverCenterX(z)) < 172 || z < -180 || z > 7250;
}

// Eight courier rings following the river bends, alternating heights so the
// pilot must manage climb, dive and bank rather than fly a straight line.
export function buildRings() {
  const plan = [
    { z: 820, off: 0, y: 205 }, { z: 1680, off: -120, y: 285 },
    { z: 2520, off: 130, y: 190 }, { z: 3380, off: 0, y: 330 },
    { z: 4240, off: -150, y: 230 }, { z: 5080, off: 110, y: 360 },
    { z: 5920, off: -60, y: 250 }, { z: 6720, off: 0, y: 310 },
  ];
  return plan.map((p, i) => ({
    index: i, x: riverCenterX(p.z) + p.off, y: p.y, z: p.z, radius: 66,
    passed: false, accuracy: 0,
  }));
}

export const LANDING_LANE = { z0: 7320, z1: 7920, halfWidth: 130 };
export function laneCenterX(z) { return riverCenterX(z); }

export function buildTown(rng) {
  const buildings = [];
  const clusters = [
    { z: 3560, side: 1, count: 34, spread: 520 },   // main lantern town
    { z: 1180, side: -1, count: 14, spread: 330 },  // south village
    { z: 6180, side: 1, count: 16, spread: 380 },   // north hamlet
  ];
  for (const c of clusters) {
    for (let i = 0; i < c.count; i++) {
      const z = c.z + (rng() - 0.5) * c.spread * 2;
      const x = riverCenterX(z) + c.side * (330 + rng() * 330);
      buildings.push({
        x, z, w: 34 + rng() * 42, d: 34 + rng() * 42,
        h: 26 + rng() * (i % 9 === 0 ? 105 : 52),
        tone: rng(), roof: rng(), seed: rng() * 100,
      });
    }
  }
  // Clock tower anchors the main town skyline.
  const tz = 3620;
  buildings.push({ x: riverCenterX(tz) + 455, z: tz, w: 44, d: 44, h: 168, tone: 0.82, roof: 0.1, seed: 7, tower: true });
  return buildings;
}

export function buildTrees(rng) {
  const trees = [];
  let guard = 0;
  while (trees.length < 720 && guard++ < 6000) {
    const x = WORLD.minX + rng() * (WORLD.maxX - WORLD.minX);
    const z = WORLD.minZ + rng() * (WORLD.maxZ - WORLD.minZ);
    const d = Math.abs(x - riverCenterX(z));
    const h = terrainHeight(x, z);
    if (d < 285 || d > 1500 || h < 18 || h > 330) continue;
    trees.push({ x, z, y: h, s: 13 + rng() * 17, tone: rng() });
  }
  return trees;
}

export function buildLanterns() {
  const lanterns = [];
  for (let z = -420; z < 8100; z += 235) {
    for (const side of [-1, 1]) {
      const x = riverCenterX(z) + side * 248;
      lanterns.push({ x, z, y: Math.max(terrainHeight(x, z), 8) + 17, phase: (z * 0.37 + side) % 6.28 });
    }
  }
  // Buoy lanterns marking the final landing lane, denser and brighter.
  for (let z = LANDING_LANE.z0; z <= LANDING_LANE.z1; z += 120) {
    for (const side of [-1, 1]) {
      lanterns.push({ x: laneCenterX(z) + side * LANDING_LANE.halfWidth, z, y: 15, phase: z * 0.11, buoy: true });
    }
  }
  return lanterns;
}

// Two stone bridges carry the canyon road over the river.
export const BRIDGES = [{ z: 2140 }, { z: 5460 }];
export const PIERS = [{ z: 240, side: 1 }, { z: 3520, side: 1 }, { z: 7480, side: -1 }];

export function buildWorld(seed = 20261220) {
  const rng = makeRng(seed);
  return {
    seed,
    rings: buildRings(),
    buildings: buildTown(rng),
    trees: buildTrees(rng),
    lanterns: buildLanterns(),
    bridges: BRIDGES,
    piers: PIERS,
    stars: Array.from({ length: 260 }, () => ({ a: rng() * Math.PI * 2, e: 0.18 + rng() * 0.75, r: 0.6 + rng() * 1.5, tw: rng() * 6.28 })),
    clouds: Array.from({ length: 26 }, () => ({ x: (rng() - 0.5) * 9000, y: 760 + rng() * 420, z: rng() * 9000 - 600, w: 700 + rng() * 1300, tone: rng() })),
  };
}
