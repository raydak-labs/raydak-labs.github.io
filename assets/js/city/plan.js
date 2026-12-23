// The town plan: blocks of houses on plates, landmarks, and the hills around them.
// A plate stands for a node of the cluster, a house for a service that runs on it.
// "u" runs along the front of the town, "v" towards the viewer; the town is turned by TURN.
export const TURN = -0.46;
export const FLOOR = 0.62; // height of a storey
export const GROUND = -1.7; // valley floor, the plates lie on it

const [cos, sin] = [Math.cos(TURN), Math.sin(TURN)];
export const toWorld = (u, v) => [u * cos + v * sin, v * cos - u * sin];
export const toTown = (x, z) => [x * cos - z * sin, z * cos + x * sin];

const GAP = 2.3;
const COLUMNS = [10.5, 12, 11, 10];
const ROWS = [9, 9.5, 9];

// The same town on every visit.
export const createRandom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const random = createRandom(11);
const between = (low, high) => low + random() * (high - low);

export const plates = [];
export const houses = [];
export const rounds = []; // towers, columns, everything turned on a lathe
export const trees = [];

const width = COLUMNS.reduce((sum, w) => sum + w + GAP, -GAP);
const depth = ROWS.reduce((sum, d) => sum + d + GAP, -GAP);

// Lanterns move in the lanes between the plates.
export const lanes = { u: [-width / 2 - GAP / 2], v: [-depth / 2 - GAP / 2] };

const house = (plate, u, v, w, d, storeys, roof, extra = {}) => {
  const item = {
    plate,
    u,
    v,
    w,
    d,
    h: storeys * FLOOR + 0.12,
    roof,
    seed: random(),
    turn: 0,
    service: true,
    ...extra,
  };
  houses.push(item);
  return item;
};
const round = (plate, u, y, v, bottom, top, h, extra = {}) =>
  (extra.look === "tree" ? trees : rounds).push({
    plate,
    u,
    y,
    v,
    bottom,
    top,
    h,
    bulge: 0,
    seed: random(),
    look: "stone",
    ...extra,
  });
const tree = (plate, u, v, size = 1, y = 0) =>
  round(plate, u, y, v, 0.12 * size, 0.1 * size, between(1, 1.5) * size, {
    bulge: between(0.42, 0.58) * size,
    look: "tree",
  });

// Fill a line with houses, wall to wall, as in the old quarters of Stuttgart.
const row = (plate, from, to, place, turn) => {
  let at = from;
  while (to - at > 0.6) {
    let w = between(1.25, 2.1);
    if (to - at - w < 1.1) w = to - at;
    const flat = random() < 0.14;
    const storeys = 2 + Math.floor(random() * 3) + (random() < 0.12 ? 1 : 0);
    const [u, v] = place(at + w / 2);
    const main = house(
      plate,
      u,
      v,
      w - 0.03,
      1.75,
      storeys,
      flat ? 0 : between(0.75, 1.05),
      { turn },
    );
    // A dormer on some roofs
    if (!flat && w > 1.5 && random() < 0.6)
      house(plate, u, v, 0.5, 1.2, 0.55, 0.22, {
        turn: turn + Math.PI / 2,
        base: main.h - 0.02,
        seed: main.seed,
        service: false,
        of: main,
      });
    at += w;
  }
};

const block = (plate) => {
  const [w, d] = [plate.w - 1.2, plate.d - 1.2];
  const [left, right] = [plate.u - w / 2, plate.u + w / 2];
  const [back, front] = [plate.v - d / 2, plate.v + d / 2];
  row(plate, left, right, (at) => [at, back + 0.88], 0);
  row(plate, left, right, (at) => [at, front - 0.88], 0);
  row(plate, back + 1.76, front - 1.76, (at) => [left + 0.88, at], Math.PI / 2);
  row(
    plate,
    back + 1.76,
    front - 1.76,
    (at) => [right - 0.88, at],
    Math.PI / 2,
  );
  for (let i = 0; i < 5; i++)
    tree(
      plate,
      plate.u + between(-0.5, 0.5) * (w - 5),
      plate.v + between(-0.5, 0.5) * (d - 5.2),
      1,
    );
};

const landmarks = {
  // Collegiate church with its two unequal towers
  church(plate) {
    const { u, v } = plate;
    house(plate, u + 0.6, v - 0.2, 5.4, 2.9, 4, 2, { look: "church" });
    house(plate, u - 2.9, v + 1.1, 1.8, 1.8, 7, 0, { look: "church" });
    round(plate, u - 2.9, 7 * FLOOR + 0.1, v + 1.1, 0.82, 0.76, 1.5);
    round(plate, u - 2.9, 7 * FLOOR + 1.6, v + 1.1, 0.95, 0.02, 0.9, {
      look: "roof",
    });
    house(plate, u - 2.7, v - 1.6, 1.5, 1.5, 6, 0, { look: "church" });
    round(plate, u - 2.7, 6 * FLOOR + 0.1, v - 1.6, 0.98, 0.02, 2.9, {
      look: "roof",
    });
    row(
      plate,
      plate.v - 4,
      plate.v + 4,
      (at) => [plate.u + plate.w / 2 - 1.5, at],
      Math.PI / 2,
    );
    for (let i = 0; i < 7; i++) tree(plate, u - 4.4 + i * 1.35, v + 3.6, 0.8);
  },
  // Old castle: four wings around a yard, round towers at the corners
  castle(plate) {
    const { u, v } = plate;
    house(plate, u, v - 2.6, 7, 2, 5, 1.3, { look: "church" });
    house(plate, u, v + 2.6, 7, 2, 4, 1.2, { look: "church" });
    house(plate, u - 3, v, 3.4, 2, 4, 1.1, {
      turn: Math.PI / 2,
      look: "church",
    });
    house(plate, u + 3, v, 3.4, 2, 4, 1.1, {
      turn: Math.PI / 2,
      look: "church",
    });
    for (const [du, dv] of [
      [-3.6, 3.1],
      [3.6, 3.1],
      [3.6, -3.1],
    ]) {
      round(plate, u + du, 0, v + dv, 1, 0.96, 3.9, { look: "keep" });
      round(plate, u + du, 3.9, v + dv, 1.18, 0.03, 1.5, { look: "roof" });
    }
    tree(plate, u - 0.9, v, 0.9);
    tree(plate, u + 1, v + 0.3, 0.8);
  },
  // Main station: a long hall and its tower
  station(plate) {
    const { u, v } = plate;
    house(plate, u - 0.6, v - 1.2, 8, 3, 3, 0, { look: "office" });
    house(plate, u - 0.6, v + 1.2, 6.4, 1.5, 2, 0, { look: "office" });
    house(plate, u + 3.6, v + 0.9, 1.9, 1.9, 9, 0, { look: "church" });
    round(plate, u + 3.6, 9 * FLOOR + 0.1, v + 0.9, 0.5, 0.5, 0.35);
    for (let i = 0; i < 6; i++) tree(plate, u - 3.8 + i * 1.2, v + 3.5, 0.8);
  },
  // Castle square: lawns, chestnuts and the jubilee column
  square(plate) {
    const { u, v } = plate;
    round(plate, u, 0, v, 0.8, 0.75, 0.3);
    round(plate, u, 0.3, v, 0.2, 0.16, 4);
    round(plate, u, 4.3, v, 0.28, 0.02, 0.6, { look: "lamp" });
    house(plate, u, v - 3.1, plate.w - 1.6, 1.8, 3, 0.7, { look: "office" });
    for (let i = 0; i < 9; i++) tree(plate, u - 4.6 + i * 1.15, v + 3.6, 0.95);
    for (let i = 0; i < 4; i++) {
      tree(plate, u - plate.w / 2 + 1, v - 1.3 + i * 1.2, 0.9);
      tree(plate, u + plate.w / 2 - 1, v - 1.3 + i * 1.2, 0.9);
    }
  },
  // Offices of our time
  offices(plate) {
    const { u, v } = plate;
    house(plate, u - 2.6, v - 1.6, 2.6, 2.6, 8, 0, { look: "office" });
    house(plate, u + 1, v - 2, 2.4, 2.8, 5, 0, { look: "office" });
    row(plate, u - 4.4, u + 4.4, (at) => [at, v + 2.7], 0);
    row(plate, v - 3.7, v + 1.7, (at) => [u + 3.6, at], Math.PI / 2);
    for (let i = 0; i < 4; i++) tree(plate, u - 3.4 + i * 1.3, v + 0.9, 0.85);
  },
};

const SPECIAL = {
  "1/1": "church",
  "2/0": "castle",
  "0/0": "station",
  "2/1": "square",
  "3/1": "offices",
};
let v = -depth / 2;
ROWS.forEach((d, y) => {
  let u = -width / 2;
  COLUMNS.forEach((w, x) => {
    const plate = { u: u + w / 2, v: v + d / 2, w, d, index: plates.length };
    plates.push(plate);
    (landmarks[SPECIAL[`${x}/${y}`]] ?? block)(plate);
    u += w + GAP;
    if (y === 0) lanes.u.push(u - GAP / 2);
  });
  v += d + GAP;
  lanes.v.push(v - GAP / 2);
});

// Staging: one block of its own in front of the town
export const staging = {
  u: -width / 2 + 13.5,
  v: depth / 2 + GAP * 1.9 + 4.5,
  w: 11,
  d: 9,
  index: plates.length,
  staging: true,
};
plates.push(staging);
block(staging);

// The layers under a block, for the section about the platform. Out of sight everywhere else.
export const layers = [1, 2, 3, 4].map((layer) => {
  const plate = { ...staging, index: plates.length, staging: false, layer };
  plates.push(plate);
  return plate;
});

// Hills: flat in the middle, a ridge around the back and the sides, open towards the viewer.
const smooth = (low, high, x) => {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
export const heightAt = (x, z) => {
  const waves =
    Math.sin(x * 0.07 + 1.3) * 1.6 +
    Math.sin(x * 0.13 - z * 0.05) * 1.1 +
    Math.sin(z * 0.11 + x * 0.03) * 1.2;
  const back = smooth(-25, -50, z + Math.abs(x + 8) * 0.1);
  const left = smooth(-38, -70, x + z * 0.1);
  const right = smooth(34, 62, x - z * 0.12);
  const rise = 1 - (1 - back) * (1 - left * 0.8) * (1 - right * 0.95);
  // Behind the ridge the land falls away, so the sky begins there.
  const beyond = smooth(-48, -78, z) + smooth(66, 90, Math.abs(x));
  return (
    GROUND +
    rise *
      (6 + waves * 0.7 + 2.6 * smooth(10, 45, x) + 1.6 * smooth(-20, -60, x)) -
    beyond * 16
  );
};

export const TOWER = [31, -46];
const [tx, tz] = TOWER;
const foot = heightAt(tx, tz) - 0.4;
const tower = (y, bottom, top, h, look, bulge = 0) =>
  rounds.push({
    x: tx,
    z: tz,
    y: foot + y * 0.74,
    h: h * 0.74,
    bottom: bottom * 0.85,
    top: top * 0.85,
    bulge,
    look,
    seed: 0.5,
  });
tower(0, 1.05, 0.42, 13.4, "stone");
tower(13, 0.55, 1.75, 0.8, "stone");
tower(13.8, 1.85, 1.85, 1.15, "deck");
tower(14.95, 1.95, 1.7, 0.18, "stone");
tower(15.13, 1.3, 1.2, 0.5, "deck");
tower(15.63, 0.32, 0.26, 2.2, "stone");
tower(17.8, 0.16, 0.05, 3.6, "stone");
tower(21.3, 0.16, 0.16, 0.3, "beacon");

// Woods and lit houses on the slopes
for (let i = 0; i < 8000; i++) {
  const x = between(-84, 80);
  const z = between(-58, 14);
  const y = heightAt(x, z);
  const steep = y - GROUND;
  if (steep < 0.8 || z < -52 || Math.hypot(x - tx, z - tz) < 2.2) continue;
  const wood = steep > 4.2 ? 1 : 0.22;
  const settled = Math.sin(x * 0.16) + Math.sin(z * 0.23 + x * 0.05) > 0.1;
  if (random() < wood * 0.6) {
    const size = between(0.7, 1.25);
    trees.push({
      x,
      z,
      y: y - 0.4,
      bottom: 0.2,
      top: 0.1,
      h: 1.6 * size,
      bulge: 0.7 * size,
      look: "tree",
      seed: random(),
    });
  } else if (steep < 6.5 && settled && (x > 2 || x < -58) && random() < 0.2)
    houses.push({
      x,
      z,
      base: y - 0.5,
      w: between(1.3, 2),
      d: 1.5,
      h: between(1.6, 2.4),
      roof: 0.8,
      seed: random(),
      turn: between(-0.4, 0.4),
      service: false,
    });
}

// World position of everything, once. Trees in town are the first ones already.
for (const item of [...houses, ...rounds, ...trees, ...plates]) {
  if (item.u !== undefined) [item.x, item.z] = toWorld(item.u, item.v);
  item.angle =
    (item.turn ?? 0) + (item.plate || item.index !== undefined ? TURN : 0);
}
