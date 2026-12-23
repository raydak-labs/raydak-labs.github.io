// Draws the town. What happens in it is decided in director.js; here it is only looked at.
import { createToolkit, SCREEN } from "./gl.js";
import * as shaders from "./shaders.js";
import {
  createRandom,
  heightAt,
  houses,
  plates,
  rounds,
  trees,
} from "./plan.js";

const LOOKS = {
  stone: 0,
  tree: 1,
  roof: 2,
  keep: 3,
  deck: 4,
  lamp: 5,
  beacon: 6,
  lantern: 7,
};
const FLOATS = 12; // per instance: place and angle, size, seed / power / look
const LANTERNS = 3;
// Only trees in town move, and they come first in the list; the woods are written once.
const townTrees = trees.filter(({ plate }) => plate).length;

const meshes = {
  // x, step, z, roof?, normal
  house() {
    const out = [];
    const quad = (n, roof, ...p) => {
      for (const i of [0, 1, 2, 0, 2, 3]) out.push(...p[i], roof, ...n, 0);
    };
    const [l, r] = [-0.5, 0.5];
    quad([0, 0, 1], 0, [l, 0, r], [r, 0, r], [r, 1, r], [l, 1, r]);
    quad([0, 0, -1], 0, [r, 0, l], [l, 0, l], [l, 1, l], [r, 1, l]);
    for (const x of [l, r]) {
      const n = [Math.sign(x), 0, 0];
      quad(n, 0, [x, 0, l], [x, 0, r], [x, 1, r], [x, 1, l]);
      quad(n, 0, [x, 1, l], [x, 1, r], [x, 2, 0], [x, 2, 0]);
    }
    quad([0, 0, 1], 1, [l, 1, r], [r, 1, r], [r, 2, 0], [l, 2, 0]);
    quad([0, 0, -1], 1, [r, 1, l], [l, 1, l], [l, 2, 0], [r, 2, 0]);
    return out;
  },
  round(sides, rings) {
    const out = [];
    const point = (i, t, middle = 0) => {
      const a = (i / sides) * Math.PI * 2;
      out.push(Math.cos(a), t, Math.sin(a), middle, 0, 0, 0, 0);
    };
    for (let i = 0; i < sides; i++) {
      for (let k = 1; k < rings.length; k++) {
        const [low, high] = [rings[k - 1], rings[k]];
        (point(i, low), point(i + 1, low), point(i + 1, high));
        (point(i, low), point(i + 1, high), point(i, high));
      }
      (point(i, 1), point(i + 1, 1), point(i, 1, 1));
    }
    return out;
  },
  slab() {
    const out = [];
    const rim = [];
    for (const [x, z, from] of [
      [1, 1, 0],
      [-1, 1, 1],
      [-1, -1, 2],
      [1, -1, 3],
    ])
      for (let i = 0; i <= 6; i++) {
        const a = ((from + i / 6) * Math.PI) / 2;
        rim.push([x, z, Math.cos(a), Math.sin(a)]);
      }
    rim.forEach(([x, z, dx, dz], i) => {
      const [x2, z2, dx2, dz2] = rim[(i + 1) % rim.length];
      const side = (h, shape) => [x, h, z, shape, dx, 0, dz, 0];
      const next = (h, shape) => [x2, h, z2, shape, dx2, 0, dz2, 0];
      out.push(0, 0, 0, 0, 0, 0, 0, 1);
      out.push(x, 0, z, 0, dx, 0, dz, 1, x2, 0, z2, 0, dx2, 0, dz2, 1);
      out.push(...side(0, 0), ...side(1, 1), ...next(1, 1));
      out.push(...side(0, 0), ...next(1, 1), ...next(0, 0));
    });
    return out;
  },
  land() {
    const out = [];
    const [from, to, near, far, step] = [-140, 140, 80, -120, 2.5];
    const corner = (x, z) => {
      const y = heightAt(x, z);
      const e = 1.2;
      const n = [
        heightAt(x - e, z) - heightAt(x + e, z),
        2 * e,
        heightAt(x, z - e) - heightAt(x, z + e),
      ];
      const length = Math.hypot(...n);
      out.push(x, y, z, 0, n[0] / length, n[1] / length, n[2] / length, 0);
    };
    for (let z = far; z < near; z += step)
      for (let x = from; x < to; x += step) {
        (corner(x, z), corner(x, z + step), corner(x + step, z + step));
        (corner(x, z), corner(x + step, z + step), corner(x + step, z));
      }
    return out;
  },
};

// Between two pieces of work, so that the page keeps reacting while the town is built
const pause = () => new Promise((done) => setTimeout(done));

// Four layers of soft noise that repeat without a seam
const createNoise = async (size) => {
  const random = createRandom(5); // the same clouds as in the still images
  const data = new Uint8Array(size * size * 4);
  for (let channel = 0; channel < 4; channel++) {
    const sum = new Float32Array(size * size);
    for (let cells = 4, weight = 0.5; cells <= 64; cells *= 2, weight /= 2) {
      await pause();
      const grid = Float32Array.from({ length: cells * cells }, random);
      const at = (x, y) => grid[(y % cells) * cells + (x % cells)];
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const [gx, gy] = [(x / size) * cells, (y / size) * cells];
          const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
          let [fx, fy] = [gx - ix, gy - iy];
          fx *= fx * (3 - 2 * fx);
          fy *= fy * (3 - 2 * fy);
          sum[y * size + x] +=
            weight *
            ((at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) +
              (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy);
        }
    }
    sum.forEach((v, i) => (data[i * 4 + channel] = Math.min(255, v * 262)));
  }
  return data;
};

export async function createRenderer(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false });
  if (
    !gl ||
    !(
      gl.getExtension("EXT_color_buffer_float") ||
      gl.getExtension("EXT_color_buffer_half_float")
    )
  )
    return null;
  const kit = createToolkit(gl);

  const sources = {
    house: [shaders.HOUSE, shaders.SURFACE],
    round: [shaders.ROUND, shaders.SURFACE],
    slab: [shaders.SLAB, shaders.SURFACE],
    land: [shaders.LAND, shaders.SURFACE],
    footprint: [shaders.FOOTPRINT, shaders.HEIGHT],
    halo: [shaders.HALO, shaders.HALO_LIGHT],
  };
  const screens = {
    sky: "SKY",
    blur: "BLUR",
    trail: "TRAIL",
    trailLight: "TRAIL_LIGHT",
    push: "PUSH",
    divergence: "DIVERGENCE",
    pressure: "PRESSURE",
    project: "PROJECT",
    carry: "CARRY",
    drift: "DRIFT",
    fog: "FOG",
    down: "DOWN",
    up: "UP",
    picture: "PICTURE",
  };
  const programs = {};
  for (const [name, [vertex, fragment]] of Object.entries(sources))
    programs[name] = kit.link(vertex, fragment);
  for (const [name, source] of Object.entries(screens))
    programs[name] = kit.link(SCREEN, shaders[source]);
  await kit.ready(Object.values(programs));

  const clouds = await createNoise(256);
  const noise = kit.createTexture(256, 256, {
    format: gl.RGBA8,
    type: gl.UNSIGNED_BYTE,
    wrap: gl.REPEAT,
    data: clouds,
  });
  await pause();

  const buffer = (data, usage = gl.STATIC_DRAW) => {
    const made = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, made);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return made;
  };
  const attribute = (location, size, stride, offset, divisor = 0) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(
      location,
      size,
      gl.FLOAT,
      false,
      stride * 4,
      offset * 4,
    );
    gl.vertexAttribDivisor(location, divisor);
  };
  const mesh = (vertices, instances, corner = false) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(new Float32Array(vertices));
    if (corner) attribute(0, 2, 2, 0);
    else {
      attribute(0, 4, 8, 0);
      attribute(1, 4, 8, 4);
    }
    if (instances) {
      gl.bindBuffer(gl.ARRAY_BUFFER, instances.buffer);
      for (let i = 0; i < 3; i++) attribute(2 + i, 4, FLOATS, i * 4, 1);
    }
    const count = vertices.length / (corner ? 2 : 8);
    return () => {
      gl.bindVertexArray(vao);
      if (instances)
        gl.drawArraysInstanced(gl.TRIANGLES, 0, count, instances.count);
      else gl.drawArrays(gl.TRIANGLES, 0, count);
    };
  };
  const instances = (count) => {
    const data = new Float32Array(count * FLOATS);
    return { data, count, buffer: buffer(data, gl.DYNAMIC_DRAW) };
  };
  const upload = (set, count = set.count) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, set.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, set.data, 0, count * FLOATS);
  };

  const sets = {
    houses: instances(houses.length),
    rounds: instances(rounds.length + LANTERNS),
    trees: instances(trees.length),
    plates: instances(plates.length),
  };
  const write = (set, i, ...values) => set.data.set(values, i * FLOATS);
  const HOUSE_LOOKS = { church: 1, office: 2 };
  let woodsHidden = null;
  const fill = (town) => {
    houses.forEach((h, i) => {
      const { y = 0, tilt = 0, power = 1, alarm = 0 } = town.house(h);
      write(
        sets.houses,
        i,
        h.x,
        y + (h.base ?? 0),
        h.z,
        h.angle + tilt,
        h.w,
        h.h,
        h.d,
        h.roof,
        h.seed,
        power,
        HOUSE_LOOKS[h.look] ?? 0,
        alarm,
      );
    });
    const all = town.layered !== woodsHidden;
    woodsHidden = town.layered;
    const turned = (set, items) =>
      items.forEach((r, i) =>
        write(
          set,
          i,
          r.x,
          r.y + town.lift(r),
          r.z,
          0,
          r.bottom,
          r.top,
          r.h,
          r.bulge,
          r.seed,
          1,
          LOOKS[r.look],
          0,
        ),
      );
    turned(sets.rounds, rounds);
    turned(sets.trees, all ? trees : trees.slice(0, townTrees));
    town.lanterns.forEach(({ x, y, z, glow }, i) =>
      write(
        sets.rounds,
        rounds.length + i,
        x,
        y,
        z,
        0,
        0.02,
        0.02,
        0.9 * Math.min(1, glow * 2),
        0.42 * Math.min(1, glow * 2),
        0,
        glow,
        LOOKS.lantern,
        0,
      ),
    );
    plates.forEach((p, i) => {
      const { y, fresh, power = 1 } = town.plate(p);
      write(
        sets.plates,
        i,
        p.x,
        y,
        p.z,
        p.angle,
        p.w,
        p.layer ? 0.55 : 1.25,
        p.d,
        fresh,
        p.layer ?? 0,
        power,
        0,
        0,
      );
    });
    for (const set of [sets.houses, sets.rounds, sets.plates]) upload(set);
    upload(sets.trees, all ? trees.length : townTrees);
  };

  const draw = {
    house: mesh(meshes.house(), sets.houses),
    round: mesh(meshes.round(16, [0, 0.25, 0.5, 0.75, 1]), sets.rounds),
    tree: mesh(meshes.round(7, [0, 0.12, 0.3, 0.6, 0.85, 1]), sets.trees),
    slab: mesh(meshes.slab(), sets.plates),
  };
  await pause();
  {
    const land = meshes.land();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(new Float32Array(land));
    attribute(0, 3, 8, 0);
    attribute(1, 3, 8, 4);
    draw.land = () => {
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, land.length / 8);
    };
  }
  const corners = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
  draw.footprint = mesh(corners, sets.houses, true);
  draw.halo = draw.footprint;

  const maps = {
    heights: kit.createField(192, 192),
    lights: kit.createTarget(256, 256),
    trail: kit.createField(384, 384),
    flow: kit.createField(96, 96),
    pressure: kit.createField(96, 96),
    divergence: kit.createTarget(96, 96),
    mist: kit.createField(256, 256),
  };
  const px = (size) => [1 / size, 1 / size];

  // The picture itself, in the size of the canvas
  let view = null;
  const samples = Math.min(
    4,
    Math.max(
      0,
      ...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES),
    ),
  );
  const resize = (width, height) => {
    if (view?.width === width && view?.height === height) return;
    canvas.width = width;
    canvas.height = height;
    view?.free();
    const scene = kit.createTarget(width, height);
    const buffers = [gl.RGBA16F, gl.DEPTH_COMPONENT24].map((format) => {
      const made = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, made);
      gl.renderbufferStorageMultisample(
        gl.RENDERBUFFER,
        samples,
        format,
        width,
        height,
      );
      return made;
    });
    const smooth = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, smooth);
    [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT].forEach((slot, i) =>
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        slot,
        gl.RENDERBUFFER,
        buffers[i],
      ),
    );
    const part = (n) =>
      kit.createTarget(
        Math.max(1, Math.round(width / n)),
        Math.max(1, Math.round(height / n)),
      );
    const down = [2, 4, 8, 16, 32].map(part);
    const up = [2, 4, 8, 16].map(part);
    const fog = part(2);
    view = {
      width,
      height,
      scene,
      smooth,
      down,
      up,
      fog,
      free() {
        for (const target of [scene, fog, ...down, ...up]) target.free();
        buffers.forEach((made) => gl.deleteRenderbuffer(made));
        gl.deleteFramebuffer(smooth);
      },
    };
  };

  const world = (x, z) => [
    (x - shaders.VALLEY_AT[0]) / shaders.VALLEY + 0.5,
    (z - shaders.VALLEY_AT[1]) / shaders.VALLEY + 0.5,
  ];

  // Let the mist move for a moment. "stirs" are pushes: x, z, radius, burst, thinning, force x, force z.
  const stirMist = (stirs, dt, time, fillRate) => {
    const { flow, pressure, divergence, mist } = maps;
    const cell = px(96);
    for (const [x, z, radius, burst, , fx, fz] of stirs)
      kit.pass(programs.push, flow, {
        source: flow,
        px: cell,
        stir: [...world(x, z), radius / shaders.VALLEY, burst / shaders.VALLEY],
        force: [fx / shaders.VALLEY, fz / shaders.VALLEY],
      });
    kit.pass(programs.divergence, divergence, { flow, px: cell });
    for (let i = 0; i < 8; i++)
      kit.pass(programs.pressure, pressure, { pressure, divergence, px: cell });
    kit.pass(programs.project, flow, { flow, pressure, px: cell });
    kit.pass(programs.carry, flow, {
      source: flow,
      flow,
      noise,
      dt,
      time,
      keep: Math.exp(-dt * 0.9),
      px: cell,
    });
    const strongest = stirs.at(-1);
    kit.pass(programs.drift, mist, {
      source: mist,
      flow,
      dt,
      px: px(256),
      fill: 1 - Math.exp(-dt * fillRate),
      stir: strongest
        ? [
            ...world(strongest[0], strongest[1]),
            strongest[2] / shaders.VALLEY,
            strongest[4],
          ]
        : [0, 0, 1, 0],
    });
  };

  const drawMaps = (town, light, { dt, time }) => {
    gl.disable(gl.DEPTH_TEST);
    // Heights, taking the highest at each spot, then softened
    kit.use(programs.footprint, {});
    kit.drawTo(maps.heights.front);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    draw.footprint();
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.BLEND);
    for (const spread of [1, 1.6])
      for (const along of [
        [spread / 192, 0],
        [0, spread / 192],
      ])
        kit.pass(programs.blur, maps.heights, { source: maps.heights, along });

    const steps = town.lanterns.map(({ x, z, before }) => [
      before[0],
      before[1],
      x,
      z,
    ]);
    kit.pass(programs.trail, maps.trail, {
      source: maps.trail,
      step0: steps[0],
      step1: steps[1],
      step2: steps[2],
      glow: [...town.lanterns.map(({ glow }) => glow), 0],
      keep: Math.exp(-dt * 0.32),
    });

    kit.drawTo(maps.lights);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    kit.use(programs.halo, { lamp: light.lamp, lit: light.lit, time });
    draw.halo();
    kit.pass(programs.trailLight, maps.lights, {
      source: maps.trail,
      shown: town.record,
    });
    gl.disable(gl.BLEND);
  };

  const drawPicture = (town, camera, light, time) => {
    const { width, height, scene, smooth, down, up, fog } = view;
    const values = {
      ...light,
      ...camera,
      time,
      noise,
      heights: maps.heights,
      lights: maps.lights,
      mist: maps.mist,
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, smooth);
    gl.viewport(0, 0, width, height);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    kit.pass(programs.sky, { buffer: smooth, width, height }, values);
    gl.enable(gl.DEPTH_TEST);
    for (const name of ["house", "round", "slab", "land"]) {
      if (name === "land" && town.layered) continue;
      kit.use(programs[name], values);
      draw[name]();
      if (name === "round") draw.tree();
    }
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, smooth);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.buffer);
    gl.blitFramebuffer(
      0,
      0,
      width,
      height,
      0,
      0,
      width,
      height,
      gl.COLOR_BUFFER_BIT,
      gl.NEAREST,
    );

    kit.pass(programs.fog, fog, { ...values, scene });
    let source = scene;
    for (const target of down) {
      kit.pass(programs.down, target, {
        source,
        px: [1 / target.width, 1 / target.height],
      });
      source = target;
    }
    let wider = down.at(-1);
    for (let i = up.length - 1; i >= 0; i--) {
      kit.pass(programs.up, up[i], {
        source: down[i],
        wider,
        px: [1 / wider.width, 1 / wider.height],
      });
      wider = up[i];
    }
    kit.pass(programs.picture, null, {
      scene,
      fog,
      bloom: up[0],
      soft: up[0],
      focus: light.focus,
      bare: light.bare,
      px: [1 / fog.width, 1 / fog.height],
    });
  };

  // Let the mist spread before anyone sees it.
  for (let i = 0; i < 40; i++) stirMist([], 0.05, i * 0.4, 8);

  return {
    gl,
    resize,
    get size() {
      return view;
    },
    draw(town, camera, light, { dt, time, stirs }) {
      fill(town);
      if (dt) stirMist(stirs, dt, time, 0.22);
      drawMaps(town, light, { dt, time });
      drawPicture(town, camera, light, time);
    },
    forget() {
      for (const target of [maps.trail.front, maps.trail.back]) {
        kit.drawTo(target);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    },
  };
}
