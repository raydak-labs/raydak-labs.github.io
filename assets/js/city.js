// The town on the home page: one canvas that moves between its stages, so the browser keeps one picture at a time.
// Loaded after the page itself. Without WebGL2 the still images underneath stay.
import { createDirector } from "./city/director.js";
import { LIGHT } from "./city/light.js";
import { houses, staging, plates, FLOOR, toWorld } from "./city/plan.js";
import { createRenderer } from "./city/render.js";

// Cameras per stage, for wide and for tall frames
export const CAMERAS = {
  dusk: {
    wide: {
      at: [1, 0, 2],
      yaw: 0,
      pitch: 0.4,
      distance: 130,
      lens: 0.4,
      shift: [-0.07, 0.36],
    },
    tall: {
      at: [-15.5, 0, 14],
      yaw: 0,
      pitch: 0.42,
      distance: 178,
      lens: 0.4,
      shift: [0, 0.36],
    },
  },
  night: {
    wide: {
      at: [-12, 0, 17],
      yaw: 0.06,
      pitch: 0.5,
      distance: 84,
      lens: 0.36,
      shift: [-0.8, 0.08],
    },
    tall: {
      at: [-16.5, 0.5, 12.5],
      yaw: 0.06,
      pitch: 0.5,
      distance: 72,
      lens: 0.3,
      shift: [0, 0],
    },
  },
  layers: {
    wide: {
      at: [staging.x, -1.6, staging.z],
      yaw: 0.2,
      pitch: 0.42,
      distance: 100,
      lens: 0.29,
      shift: [0, 0],
    },
    tall: {
      at: [staging.x, -1.6, staging.z],
      yaw: 0.2,
      pitch: 0.42,
      distance: 100,
      lens: 0.29,
      shift: [0, 0],
    },
  },
  dawn: {
    wide: {
      at: [0, 0, 0],
      yaw: 0,
      pitch: 0.3,
      distance: 130,
      lens: 0.3,
      shift: [0, 0.4],
    },
    tall: {
      at: [12, 0, -4],
      yaw: 0,
      pitch: 0.3,
      distance: 130,
      lens: 0.3,
      shift: [0, 0.4],
    },
  },
};
// The same conditions as for the still images in stage.html
const portrait = matchMedia("(max-aspect-ratio: 21/20)");
const NARROW = {
  dusk: portrait,
  layers: portrait,
  night: matchMedia("(width < 60rem)"),
  dawn: portrait,
};
const SUN = {
  layers: [-0.45, 0.6, -0.4],
  dusk: [0.3, 0.2, -0.93],
  night: [-0.45, 0.5, -0.74],
  dawn: [-0.1, 0.2, -0.97],
};

const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => a.map((x) => x / Math.hypot(...a));

function createCamera(
  { at, yaw, pitch, distance, lens, shift: [aside, down] },
  aspect,
) {
  // Sideways in units of the height, so that every width shows the same middle
  const shift = [aside / aspect, down];
  const back = [
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  ];
  const eye = at.map((x, i) => x + back[i] * distance);
  const forward = back.map((x) => -x);
  const side = unit(cross(forward, [0, 1, 0]));
  const over = cross(side, forward);
  const tan = Math.tan(lens / 2);
  const [near, far] = [distance * 0.3, 420];
  const [sx, sy] = [1 / (tan * aspect), 1 / tan];
  const [a, b] = [(far + near) / (near - far), (2 * far * near) / (near - far)];
  const move = [side, over, back].map((axis) => -dot(axis, eye));
  // projection * view, written out; the shift moves the picture like the shift lens of an architect
  const matrix = [0, 1, 2, 3].flatMap((i) => {
    const [x, y, z] = i < 3 ? [side[i], over[i], back[i]] : move;
    const w = i < 3 ? 0 : 1;
    return [sx * x + shift[0] * z, sy * y + shift[1] * z, a * z + b * w, -z];
  });
  return {
    camera: matrix,
    eye,
    forward,
    right: side.map((x) => x * tan * aspect),
    up: over.map((x) => x * tan),
    // The picture's middle lies at -shift, so rays start from there.
    shift: [shift[0], shift[1]],
    aspect,
    reach: distance,
  };
}
const project = ({ camera: m }, [x, y, z]) => {
  const [px, py, , w] = [0, 1, 2, 3].map(
    (r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r],
  );
  return [px / w / 2 + 0.5, 0.5 - py / w / 2];
};
const rayAt = (view, x, y) => {
  const q = [x * 2 - 1 + view.shift[0], 1 - y * 2 + view.shift[1]];
  return unit(
    view.forward.map((f, i) => f + view.right[i] * q[0] + view.up[i] * q[1]),
  );
};

export async function createCity(canvas, { stages, still, onEvent }) {
  const renderer = await createRenderer(canvas);
  if (!renderer) return null;

  const stirs = [];
  const director = createDirector({
    onEvent,
    onStir: (stir) => stirs.push(stir),
  });
  let stage = null;
  let view = null;
  let time = 0;
  let last = 0;
  let frame = 0;
  let slow = false; // a device without a usable graphics card gets still pictures
  let scale = 1;
  let cost = 0;
  let count = 0;
  const lean = { x: 0, y: 0, toX: 0, toY: 0, scroll: 0 };
  const calm = () => still.matches || slow;

  const measure = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width) return false;
    const density =
      Math.min(devicePixelRatio, 1.6, Math.sqrt(2.1e6 / (width * height))) *
      (slow ? 1 : scale);
    renderer.resize(Math.round(width * density), Math.round(height * density));
    const camera =
      CAMERAS[stage.light][NARROW[stage.light].matches ? "tall" : "wide"];
    const quiet = calm();
    view = createCamera(
      {
        ...camera,
        yaw: camera.yaw + (quiet ? 0 : lean.x * 0.035),
        pitch: camera.pitch + (quiet ? 0 : lean.y * 0.02 + lean.scroll * 0.1),
      },
      width / height,
    );
    return true;
  };
  const light = () => {
    const colors = LIGHT[stage.light];
    const sunward = unit(SUN[stage.light]);
    const far = project(
      view,
      view.eye.map((x, i) => x + sunward[i] * 200 * (i === 1 ? 0 : 1)),
    );
    return {
      ...colors,
      sunward,
      sunAt: [far[0], colors.ridge],
      focus: stage.light === "layers" ? 0 : 1,
    };
  };
  // Names next to the blocks: production above the back row, staging below its block or, with more room, beside it
  const label = () => {
    const beside = stage.light === "dusk" && !portrait.matches;
    for (const element of stage.labels) {
      let [plate, u, v, y, move] = [plates[1], 0, 0, 4.6, "-50%, -100%"];
      // On a tall screen the question covers the ground in front, so the name sticks to the plate.
      if (
        element.dataset.plate === "staging" &&
        stage.light === "dusk" &&
        !beside
      )
        [plate, v, y, move] = [staging, staging.d / 2, -0.2, "-50%, -50%"];
      else if (element.dataset.plate === "staging")
        [plate, u, v, y, move] = beside
          ? [
              staging,
              -staging.w / 2,
              staging.d / 2,
              -0.4,
              "calc(-100% - 0.2rem), -60%",
            ]
          : [staging, 0, staging.d / 2, -1.6, "-50%, 0%"];
      const [x, z] = toWorld(plate.u + u, plate.v + v);
      let [px, py] = project(view, [x, y, z]);
      if (portrait.matches) px = Math.min(px, 0.84);
      const place = `${(px * canvas.clientWidth).toFixed(1)}px, ${(py * canvas.clientHeight).toFixed(1)}px`;
      element.style.transform = `translate(${place}) translate(${move})`;
      element.hidden = px < 0.03 || px > 0.9 || py < 0.05;
    }
  };

  const paint = (dt) => {
    if (!measure()) return;
    director.locate(time);
    renderer.draw(director, view, light(), {
      dt,
      time,
      stirs: stirs.splice(0, 5),
    });
    label();
    stage.element.dataset.live = "";
  };
  // Without motion: one picture for every change
  const paintStill = () => {
    if (!stage || document.hidden) return;
    director.still = true;
    director.update(time, 0);
    paint(0);
    paint(0);
  };

  const loop = (stamp) => {
    frame = 0;
    if (!stage || document.hidden) return;
    if (calm()) return paintStill();
    const gap = (stamp - last) / 1000;
    last = stamp;
    const dt = Math.min(gap, 0.25);
    // Give up sharpness first, and motion only if that does not help.
    if (gap < 1 && count++ > 4) cost += (gap - cost) * 0.12;
    if (count > 24 && cost > 0.03) {
      if (scale > 0.6) scale -= 0.2;
      else if (cost > 0.14) slow = true;
      count = 0;
      cost = 0;
    }
    for (let rest = dt; rest > 0; rest -= 0.05) {
      time += Math.min(rest, 0.05);
      director.update(time, Math.min(rest, 0.05));
    }
    lean.x += (lean.toX - lean.x) * (1 - Math.exp(-dt * 2.5));
    lean.y += (lean.toY - lean.y) * (1 - Math.exp(-dt * 2.5));
    paint(Math.min(dt, 0.05));
    frame = requestAnimationFrame(loop);
  };
  const wake = () => {
    if (frame || !stage || document.hidden) return;
    if (calm()) return paintStill();
    director.still = false;
    last = performance.now();
    count = 0;
    frame = requestAnimationFrame(loop);
  };

  /* Pointer: parts the mist, and switches a house off */
  const find = (event) => {
    const box = canvas.getBoundingClientRect();
    const [x, y] = [
      (event.clientX - box.left) / box.width,
      (event.clientY - box.top) / box.height,
    ];
    return { x, y, ray: rayAt(view, x, y) };
  };
  const houseAt = ({ ray }) => {
    let best = null;
    let nearest = Infinity;
    for (const house of houses) {
      if (!house.service || !house.plate) continue;
      const [c, s] = [Math.cos(house.angle), Math.sin(house.angle)];
      const [dx, dz] = [view.eye[0] - house.x, view.eye[2] - house.z];
      const from = [dx * c - dz * s, view.eye[1], dz * c + dx * s];
      const to = [ray[0] * c - ray[2] * s, ray[1], ray[2] * c + ray[0] * s];
      const low = [-house.w / 2, 0, -house.d / 2];
      const high = [
        house.w / 2,
        house.h + house.roof * 0.6 + FLOOR * 0.2,
        house.d / 2,
      ];
      let [enter, leave] = [0, Infinity];
      for (let i = 0; i < 3; i++) {
        const [p, q] = [
          (low[i] - from[i]) / to[i],
          (high[i] - from[i]) / to[i],
        ];
        enter = Math.max(enter, Math.min(p, q));
        leave = Math.min(leave, Math.max(p, q));
      }
      if (enter < leave && enter < nearest) [best, nearest] = [house, enter];
    }
    return best;
  };
  let previous = null;
  const move = (event) => {
    if (!stage || !view || calm()) return;
    const spot = find(event);
    if (spot.y < 0 || spot.y > 1) return void (previous = null);
    lean.toX = spot.x * 2 - 1;
    lean.toY = spot.y * 2 - 1;
    if (spot.ray[1] < -0.02) {
      const far = Math.min(-view.eye[1] / spot.ray[1], 230);
      const here = [
        view.eye[0] + spot.ray[0] * far,
        view.eye[2] + spot.ray[2] * far,
      ];
      if (previous && stirs.length < 5) {
        const push = [here[0] - previous[0], here[1] - previous[1]];
        const length = Math.hypot(...push);
        if (length > 0.05) {
          const force = Math.min(length, 6) / length;
          stirs.push([
            ...here,
            6,
            3,
            Math.min(1, length * 0.5),
            push[0] * force * 9,
            push[1] * force * 9,
          ]);
        }
      }
      previous = here;
    }
    if (stage.light === "dusk" && event.pointerType === "mouse")
      canvas.style.cursor =
        event.target === canvas && houseAt(spot) ? "pointer" : "";
  };
  addEventListener("pointermove", move, { passive: true });
  canvas.addEventListener("click", (event) => {
    if (stage?.light !== "dusk" || !view) return;
    const house = houseAt(find(event));
    if (house && director.fail(house)) wake();
  });

  const enter = (next) => {
    if (stage === next) return;
    if (stage) delete stage.element.dataset.live;
    stage = next;
    if (!stage) return;
    stage.element.append(canvas);
    renderer.forget();
    director.still = calm();
    if (stage.start) stage.start(director);
    wake();
  };

  // The stage nearest to the middle of the window gets the canvas.
  const visible = new Map();
  const watch = new IntersectionObserver(
    (entries) => {
      for (const { target, intersectionRatio } of entries)
        visible.set(target, intersectionRatio);
      const next = stages
        .filter(({ element }) => visible.get(element) > 0)
        .sort((a, b) => visible.get(b.element) - visible.get(a.element))[0];
      enter(next ?? null);
    },
    { rootMargin: "60px 0px", threshold: [0, 0.2, 0.5, 0.8] },
  );
  for (const { element } of stages) watch.observe(element);

  addEventListener(
    "scroll",
    () => {
      if (stage?.light === "dusk")
        lean.scroll = Math.min(1, scrollY / innerHeight);
    },
    { passive: true },
  );
  addEventListener("resize", () => calm() && paintStill());
  document.addEventListener("visibilitychange", wake);
  still.addEventListener("change", wake);
  canvas.addEventListener("webglcontextlost", () => {
    watch.disconnect();
    if (stage) delete stage.element.dataset.live;
    stage = null;
    canvas.remove();
  });

  // Every order may change the picture, so wake up after it.
  const act =
    (name) =>
    (...values) => {
      const result = director[name](...values);
      wake();
      return result;
    };
  const failing = act("fail");
  // Some house in full view, whatever part of the town the screen shows
  const pickHouse = () => {
    const inView = houses.filter(({ service, plate, wanted, x, z }) => {
      if (!service || !plate || plate === staging || !wanted) return false;
      const [px, py] = project(view, [x, 1, z]);
      return px > 0.25 && px < 0.75 && py > 0.55 && py < 0.8;
    });
    return inView[Math.floor(Math.random() * inView.length)];
  };
  return {
    approve: act("approve"),
    fail: () => failing(pickHouse()),
    job: act("job"),
    light: act("light"),
    spread: act("spread"),
  };
}
