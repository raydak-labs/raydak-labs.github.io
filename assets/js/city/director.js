// What happens in the town: lanterns on their way, upgrades block by block, services that fail and come back.
// Nothing here draws. Each script is a generator that waits by yielding seconds or a condition.
import { heightAt, houses, lanes, plates, staging, toWorld } from "./plan.js";

const production = plates.filter((plate) => plate !== staging && !plate.layer);
const services = houses.filter((house) => house.service);
const SPEED = 9;
const UP = 3.3; // how high the houses wait while their plate is exchanged

const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const land = (x) => (
  (x = clamp(x)),
  1 - (1 - x) ** 3 + 0.16 * Math.sin(x * Math.PI) * (x - 0.35) * 1.4
);
const nearest = (list, value) =>
  list.reduce((best, x) =>
    Math.abs(x - value) < Math.abs(best - value) ? x : best,
  );

const front = lanes.v.at(-1);
const ring = {
  left: staging.u - staging.w / 2 - 1.15,
  right: staging.u + staging.w / 2 + 1.15,
  back: staging.v - staging.d / 2 - 1.15,
  front: staging.v + staging.d / 2 + 1.15,
};
const WAIT = [staging.u + 1.5, front]; // between staging and production

export function createDirector({ onEvent, onStir }) {
  let now = 0;
  let still = false;
  let running = [];
  let record = 1;
  let recordTarget = 1;

  const homes = [
    [ring.left, ring.front],
    [lanes.u[1], lanes.v[1]],
    [lanes.u[3], lanes.v[2]],
  ];
  const lanterns = homes.map(([u, v]) => ({
    u,
    v,
    path: [],
    glow: 1,
    target: 1,
    busy: false,
    before: toWorld(u, v),
    pause: 1,
  }));
  const [agent, ...patrol] = lanterns;

  for (const plate of plates) Object.assign(plate, { since: -99, fresh: 0 });
  for (const house of services)
    Object.assign(house, { power: 1, wanted: 1, hangs: false, lift: 0 });

  /* Lanterns */
  const walk = (lantern, points) => {
    lantern.path.push(...points);
    if (still)
      [lantern.u, lantern.v] = lantern.path.splice(0).at(-1) ?? [
        lantern.u,
        lantern.v,
      ];
  };
  // Along the lanes: out to a cross lane, over to the right row, along to the target.
  const send = (lantern, u, v) => {
    lantern.path = [];
    const here = lantern.v > front + 0.5 ? front : nearest(lanes.v, lantern.v);
    const row = nearest(lanes.v, v);
    const points = [[lantern.u, here]];
    if (row !== here) {
      const cross = lanes.u.reduce((best, x) => {
        const way = (c) => Math.abs(lantern.u - c) + Math.abs(c - u);
        return way(x) < way(best) ? x : best;
      });
      points.push([cross, here], [cross, row]);
    }
    walk(lantern, [...points, [u, row]]);
  };
  const around = (lantern) =>
    walk(lantern, [
      [ring.left, ring.front],
      [ring.right, ring.front],
      [ring.right, ring.back],
      [ring.left, ring.back],
      [ring.left, ring.front],
    ]);
  const arrived = (lantern) => () => lantern.path.length === 0;

  /* Plates and houses */
  const exchange = (plate) => {
    plate.since = still ? -99 : now;
    if (still) plate.fresh = 1;
    if (!still) onStir([plate.x, plate.z, 9, 0, 0.2, 0, 0]);
  };
  const age = (plate) => now - plate.since;
  const settled = (plate) => () => age(plate) > 2.7;

  // Taken apart into its layers: how far, and which one is lit
  const layered = {
    on: false,
    spread: 0,
    wanted: 0,
    lit: [1, 0, 0, 0, 0],
    active: 0,
  };
  const AWAY = { y: -400, power: 0, fresh: 0 };

  const housing = (house) => {
    if (layered.on) {
      if (house.plate !== staging) return AWAY;
      return { y: layered.spread * 6.6, power: 0.75 + 0.35 * layered.lit[0] };
    }
    if (!house.plate) return { power: 1 };
    const owner = house.of ?? house;
    const t = age(house.plate) - owner.seed * 0.4;
    const high = UP + owner.seed * 1.1;
    let y = high * ease(t / 0.75) - high * land((t - 1.55) / 0.6);
    let tilt =
      0.05 *
      Math.sin(t * 3 + owner.seed * 20) *
      ease(t / 0.5) *
      (1 - ease((t - 1.4) / 0.4));
    if (owner.lift) {
      y = Math.max(y, owner.lift + 0.12 * Math.sin(now * 1.6));
      tilt = 0.16 * ease(owner.lift);
    }
    return {
      y,
      tilt,
      power: (owner.power ?? 1) * (house.plate.fresh ? 1.35 : 1),
      alarm: owner.wanted === 0 ? 1 - owner.power : 0,
    };
  };
  const platform = (plate) => {
    if (layered.on) {
      if (!plate.layer) return AWAY;
      return {
        y: layered.spread * (6.5 - plate.layer * 4.3) - plate.layer * 0.6,
        fresh: 0.3,
        power: layered.lit[plate.layer],
      };
    }
    if (plate.layer) return AWAY;
    const t = age(plate);
    return {
      y:
        t < 1.1
          ? -4.5 * ease((t - 0.45) / 0.6)
          : -4.5 * (1 - land((t - 1.1) / 0.6)),
      fresh: t < 1.1 && t > 0 ? 0 : plate.fresh,
    };
  };

  /* Scripts */
  const start = (script) => {
    running.push(script);
    if (still) finish(script);
    return script;
  };
  const finish = (script) => {
    while (!script.next().done);
    running = running.filter((other) => other !== script);
    for (const house of services) {
      house.power = house.wanted;
      house.lift = house.hangs ? 1.7 : 0;
    }
  };
  const waiting = new Map();
  const step = (script) => {
    const wait = waiting.get(script);
    if (wait && !wait()) return;
    waiting.delete(script);
    const { value, done } = script.next();
    if (done) running = running.filter((other) => other !== script);
    else if (typeof value === "function") waiting.set(script, value);
    else {
      const until = now + value;
      waiting.set(script, () => now >= until);
    }
  };

  const clear = ({ fresh = false } = {}) => {
    layered.on = false;
    running = [];
    waiting.clear();
    for (const plate of plates)
      Object.assign(plate, { since: -99, fresh: fresh ? 1 : 0 });
    for (const house of services)
      Object.assign(house, { wanted: 1, hangs: false });
    recordTarget = 1;
    for (const lantern of lanterns)
      Object.assign(lantern, { busy: false, target: 1, path: [] });
    [agent.u, agent.v] = homes[0];
    agent.busy = true;
    agent.before = toWorld(agent.u, agent.v);
  };

  function* rehearse() {
    around(agent);
    yield 0.6;
    exchange(staging);
    yield settled(staging);
  }
  function* roll({ breaks = 0 } = {}) {
    const order = [...production].sort(
      (a, b) => b.v - b.u * 0.35 - (a.v - a.u * 0.35),
    );
    const report = () =>
      onEvent("block", {
        done: order.filter((plate) => plate.fresh && age(plate) > 1.9).length,
        all: order.length,
      });
    send(agent, order.at(-1).u, order.at(-1).v);
    for (const plate of order) {
      exchange(plate);
      report();
      yield 0.34;
      if (breaks)
        for (const house of services)
          if (house.plate === plate && house.seed < breaks) house.wanted = 0;
    }
    while (age(order.at(-1)) < 2.7) {
      report();
      yield 0.2;
    }
  }

  function* hero() {
    yield* rehearse();
    onEvent("ask");
    send(agent, ...WAIT);
  }
  function* approve() {
    onEvent("running");
    yield* roll();
    onEvent("done");
  }
  // A whole block goes dark, and an agent brings its services back one by one.
  function* outage(house) {
    const block = services
      .filter(({ plate }) => plate === house.plate)
      .sort((a, b) => a.seed - b.seed);
    for (const other of block) other.wanted = 0;
    onEvent("outage");
    const helper = lanterns.reduce((best, lantern) => {
      const way = ({ u, v }) => Math.abs(u - house.u) + Math.abs(v - house.v);
      return !lantern.repairs && way(lantern) < way(best) ? lantern : best;
    });
    helper.repairs = helper.busy = true;
    yield 0.35;
    if (house.plate === staging) {
      helper.path = [];
      walk(helper, [
        [helper.u, front],
        [ring.right, front],
        [ring.right, ring.back],
        [house.u, ring.back],
      ]);
    } else
      send(
        helper,
        house.u,
        house.v > house.plate.v
          ? house.plate.v + house.plate.d
          : house.plate.v - house.plate.d,
      );
    yield arrived(helper);
    yield 0.45;
    for (const other of block) {
      other.wanted = 1;
      yield 1.8 / block.length;
    }
    helper.repairs = false;
    helper.busy = helper === agent;
    onEvent("healed");
    if (helper === agent) {
      yield 0.8;
      send(agent, ...WAIT);
    }
  }

  // One job, seven ways: with the whole harness, or with one part of it missing.
  const onStaging = (seed) =>
    services
      .filter((house) => house.plate === staging)
      .sort((a, b) => b.v - a.v)[seed];
  const jobs = {
    *all() {
      yield* rehearse();
      send(agent, ...WAIT);
      yield arrived(agent);
    },
    *context() {
      // Some houses still need the old plate: they cannot come down.
      const old = [1, 2, 4, 5].map(onStaging);
      around(agent);
      yield 0.6;
      exchange(staging);
      yield 1.2;
      for (const house of old) Object.assign(house, { hangs: true, wanted: 0 });
      yield settled(staging);
      send(agent, ...WAIT);
    },
    *tools() {
      // Goes round and round, and nothing moves.
      agent.target = 0.4;
      for (let i = 0; i < 6; i++) {
        around(agent);
        yield arrived(agent);
      }
    },
    *rights() {
      // Straight past staging into production.
      send(agent, lanes.u[2], lanes.v[2]);
      yield 0.5;
      const near = [...production].sort(
        (a, b) =>
          Math.hypot(a.u - staging.u, a.v - staging.v) -
          Math.hypot(b.u - staging.u, b.v - staging.v),
      );
      for (const plate of near.slice(0, 3)) {
        exchange(plate);
        yield 0.35;
        for (const house of services)
          if (house.plate === plate && house.seed < 0.8) house.wanted = 0;
      }
    },
    *checks() {
      around(agent);
      yield 0.6;
      exchange(staging);
      yield 1.8;
      for (const i of [0, 1, 3, 4]) onStaging(i).wanted = 0;
      yield settled(staging);
      send(agent, ...WAIT);
    },
    *approval() {
      yield* rehearse();
      yield* roll({ breaks: 0.45 });
    },
    *log() {
      recordTarget = 0;
      yield* rehearse();
      send(agent, lanes.u[2], front);
      yield 0.6;
      for (const i of [0, 3]) onStaging(i).wanted = 0;
      for (const plate of production.slice(-3))
        services.find((house) => house.plate === plate).wanted = 0;
      agent.target = 0;
    },
  };

  const wander = (lantern, dt) => {
    if (lantern.busy || lantern.path.length || still) return;
    lantern.pause -= dt;
    if (lantern.pause > 0) return;
    lantern.pause = 0.8 + Math.random() * 2.5;
    send(
      lantern,
      lanes.u[Math.floor(Math.random() * lanes.u.length)],
      lanes.v[Math.floor(Math.random() * lanes.v.length)],
    );
  };

  return {
    lanterns,
    get record() {
      return record;
    },
    set still(on) {
      still = on;
      if (!on) return;
      for (const script of [...running]) finish(script);
      for (const lantern of lanterns) walk(lantern, []);
      for (const plate of plates)
        if (age(plate) < 3) Object.assign(plate, { since: -99, fresh: 1 });
    },
    house: housing,
    plate: platform,
    lift({ plate, look }) {
      if (!plate) return layered.on ? AWAY.y : 0;
      if (look === "tree" && !layered.on) return platform(plate).y * 0.98;
      return housing({ plate, seed: 0.4 }).y;
    },
    get layered() {
      return layered.on;
    },
    update(time, dt) {
      now = time;
      for (const script of [...running]) step(script);
      for (const plate of plates)
        if (age(plate) > 1.1 && age(plate) < 3) {
          if (!plate.fresh) onStir([plate.x, plate.z, 8, 26, 0, 0, 0]);
          plate.fresh = 1;
        }
      for (const house of services) {
        const flicker =
          house.wanted < house.power && Math.random() < 0.3 ? 0.6 : 0;
        house.power +=
          (house.wanted - house.power) * (1 - Math.exp(-dt * 7)) +
          flicker * dt * 20 * (house.power > 0.1);
        house.power = clamp(house.power);
        house.lift +=
          ((house.hangs ? 1.7 : 0) - house.lift) * (1 - Math.exp(-dt * 6));
      }
      const quick = still ? 1 : 1 - Math.exp(-dt * 5);
      layered.spread += (layered.wanted - layered.spread) * quick;
      layered.lit.forEach(
        (lit, i) => (layered.lit[i] += ((i === layered.active) - lit) * quick),
      );
      record += (recordTarget - record) * (1 - Math.exp(-dt * 3));
      for (const lantern of lanterns) {
        wander(lantern, dt);
        lantern.glow +=
          (lantern.target - lantern.glow) * (1 - Math.exp(-dt * 4));
        let way =
          dt *
          (lantern.repairs
            ? SPEED * 2.4
            : lantern.busy
              ? SPEED * 1.9
              : SPEED * 0.5);
        while (way > 0 && lantern.path.length) {
          const [u, v] = lantern.path[0];
          const rest = Math.hypot(u - lantern.u, v - lantern.v);
          if (rest <= way) {
            [lantern.u, lantern.v] = lantern.path.shift();
            way -= rest;
          } else {
            lantern.u += ((u - lantern.u) / rest) * way;
            lantern.v += ((v - lantern.v) / rest) * way;
            way = 0;
          }
        }
      }
    },
    // Where the lanterns are now, and where they were in the picture before
    locate(time) {
      lanterns.forEach((lantern, i) => {
        lantern.before =
          lantern.x === undefined
            ? toWorld(lantern.u, lantern.v)
            : [lantern.x, lantern.z];
        [lantern.x, lantern.z] = toWorld(lantern.u, lantern.v);
        lantern.y = 0.5 + 0.12 * Math.sin(time * 2 + i * 2);
      });
    },
    opening() {
      clear();
      for (const lantern of lanterns) lantern.glow = 1;
      start(hero());
    },
    approve: () => start(approve()),
    fail(house) {
      if (
        !house?.service ||
        !house.plate ||
        !house.wanted ||
        age(house.plate) < 3
      )
        return false;
      start(outage(house));
      return true;
    },
    job(name) {
      clear();
      start(jobs[name]());
    },
    // The platform in layers. "spread" is 0 for a closed block and 1 for a fully opened one.
    takeApart() {
      clear();
      layered.on = true;
      for (const lantern of lanterns) lantern.target = lantern.glow = 0;
    },
    spread(value) {
      layered.wanted = value;
    },
    light(layer) {
      layered.active = layer;
    },
    quiet: () => clear(),
    rest() {
      clear({ fresh: true });
      agent.busy = false;
    },
  };
}
