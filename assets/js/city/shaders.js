// Everything the graphics card runs for the city. Units are town units: a storey is .62 high.
import { FLOOR, GROUND } from "./plan.js";
import { HEAD } from "./gl.js";

export const TOWN = 96; // side of the square that the height and light maps cover
export const VALLEY = 170; // the same for the mist
export const VALLEY_AT = [0, -12]; // its centre
export const MIST = 4.2; // upper edge of the mist above the valley floor

const LOOKS = `
const int STONE = 0, TREE = 1, ROOF = 2, KEEP = 3, DECK = 4, LAMP = 5, BEACON = 6, LANTERN = 7;
const int WALL = 10, TILES = 11, PLATE = 12, RIM = 13, HILL = 14;`;

const MAPS = `
vec2 town(vec2 p) { return p / ${TOWN.toFixed(1)} + .5; }
vec2 valley(vec2 p) { return (p - vec2(${VALLEY_AT.map((n) => n.toFixed(1))})) / ${VALLEY.toFixed(1)} + .5; }`;

const INSTANCE = `
layout(location = 0) in vec4 shape;
layout(location = 1) in vec4 side;
layout(location = 2) in vec4 at;   // x, y, z, angle
layout(location = 3) in vec4 size; // meaning depends on the mesh
layout(location = 4) in vec4 info; // seed, power, look, alarm
uniform mat4 camera;
out vec3 point; out vec3 normal; out vec4 wall; flat out vec4 data; flat out int look; flat out float alarm;
vec3 turn(vec3 p) { float c = cos(at.w), s = sin(at.w); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
void place(vec3 p, vec3 n) { alarm = info.w; point = turn(p) + at.xyz; normal = turn(n); gl_Position = camera * vec4(point, 1.); }`;

// Unit house: "shape" is x, step (0 floor, 1 eaves, 2 ridge), z and 1 on the roof.
export const HOUSE = `${HEAD}${LOOKS}${INSTANCE}
void main() {
  float slope = shape.w, y = shape.y < .5 ? 0. : shape.y < 1.5 ? size.y : size.y + size.w;
  vec3 p = vec3(shape.x * size.x, y, shape.z * size.z), n = side.xyz;
  if (slope > .5) {
    float over = size.w > 0. ? .16 : .04;
    p.x += sign(shape.x) * over * .5; p.z += sign(shape.z) * over;
    if (shape.y < 1.5) p.y -= size.w > 0. ? over * size.w / (size.z * .5) : -.02;
    n = normalize(vec3(0., size.z * .5, side.z * size.w));
  }
  wall = abs(side.x) > .5 ? vec4(shape.z * size.z + size.z * .5, y, size.z, size.y) : vec4(shape.x * size.x + size.x * .5, y, size.x, size.y);
  data = vec4(info.xy, info.z, side.x * 2. + side.z);
  look = slope > .5 ? TILES : WALL;
  place(p, n);
}`;

// Turned shapes: "shape" is cos, height 0..1, sin; the size is bottom, top, height, bulge.
export const ROUND = `${HEAD}${LOOKS}${INSTANCE}
void main() {
  float t = shape.y, r = mix(size.x, size.y, t) + size.w * sqrt(max(0., 1. - pow(t * 2.2 - 1.2, 2.))) * step(.09, t);
  if (info.z > .5 && info.z < 1.5) r *= 1. + .16 * sin(shape.x * 3. + info.x * 40.) * sin(shape.y * 6. + shape.z * 2. + info.x * 90.);
  if (shape.w > .5) r = 0.;
  float tilt = (size.x - size.y) / max(size.z, .01) + (size.w > 0. ? (t * 2. - 1.1) * 1.3 : 0.);
  vec3 n = shape.w > .5 ? vec3(0., 1., 0.) : normalize(vec3(shape.x, tilt, shape.z));
  wall = vec4(atan(shape.z, shape.x) * 1.2 + 4., t * size.z, 7.5, size.z);
  data = info; look = int(info.z + .5);
  place(vec3(shape.x * r, t * size.z, shape.z * r), n);
}`;

// Plates with round corners: "shape" is corner x, height, corner z; "side" the direction from there.
export const SLAB = `${HEAD}${LOOKS}${INSTANCE}
void main() {
  float r = shape.w > .5 ? .9 : .82;
  vec2 q = shape.xz * (size.xz * .5 - .9) + side.xz * (shape.w > 1.5 ? 0. : r);
  wall = vec4(q, size.xz); data = vec4(info.xy, size.w, info.z);
  look = side.w > .5 ? PLATE : RIM;
  place(vec3(q.x, -shape.y * size.y, q.y), side.w > .5 ? vec3(0., 1., 0.) : vec3(side.x, 0., side.z));
}`;

export const LAND = `${HEAD}${LOOKS}
layout(location = 0) in vec3 at; layout(location = 1) in vec3 up;
uniform mat4 camera; out vec3 point; out vec3 normal; out vec4 wall; flat out vec4 data; flat out int look; flat out float alarm;
void main() { point = at; normal = up; wall = vec4(0.); data = vec4(0.); look = HILL; alarm = 0.; gl_Position = camera * vec4(at, 1.); }`;

export const SURFACE = `${HEAD}${LOOKS}${MAPS}
in vec3 point; in vec3 normal; in vec4 wall; flat in vec4 data; flat in int look; flat in float alarm;
out vec4 o;
uniform sampler2D heights, lights, noise;
uniform vec3 eye, above, below, sun, sunward, haze, lamp;
uniform float lit, time, reach;

float hash(vec3 p) {
  uvec3 q = uvec3(ivec3(floor(p * 64.))) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u; n ^= n >> 15; return float(n * 2246822519u) / 4294967295.;
}
// Soft box around the middle of a cell, wide by "half"
vec2 frame(vec2 cell, vec2 half_, vec2 soft) { return 1. - smoothstep(half_ - soft, half_ + soft, abs(cell - .5)); }

// Windows on a wall: how much glass, and how brightly each one is lit
vec3 windows(vec2 p, vec2 wide, float seed, float power, float side, bool office, out float glass) {
  float storeys = max(1., floor(wide.y / ${FLOOR}));
  float across = max(1., floor(wide.x / (office ? .5 : .46)));
  vec2 grid = vec2(p.x / wide.x * across, p.y / ${FLOOR});
  vec2 cell = floor(grid), soft = clamp(fwidth(grid) * .7, .02, .5);
  vec2 box = frame(fract(grid), office ? vec2(.44, .32) : vec2(.25, .3), soft);
  glass = box.x * box.y * step(grid.y, storeys) * step(0., p.y);
  float shop = cell.y < .5 ? .25 : 0.;
  float die = hash(vec3(seed * 91., cell.x + side * 13., cell.y));
  // Now and then somebody goes to bed, or gets up.
  float shift = hash(vec3(cell.x + side * 7., seed * 37., cell.y + floor(time / 9. + die * 9.)));
  float on = step(mix(die, shift, .22), lit + shop) * (.45 + .75 * hash(vec3(cell, seed * 17.)));
  vec3 warm = mix(lamp, vec3(1., .74, .46), hash(vec3(seed, cell.yx)) * .5);
  return warm * on * glass * power;
}

void main() {
  vec3 n = normalize(normal), seen = normalize(eye - point);
  float seed = data.x, power = data.y, away = distance(eye, point);
  vec3 base = vec3(.3), glow = vec3(0.);
  float glass = 0., ground = 0.;
  if (look == WALL) {
    bool office = data.z > 1.5, old = data.z > .5 && !office;
    vec3 tone = seed < .25 ? vec3(.68, .56, .5) : seed < .5 ? vec3(.72, .63, .62) : seed < .75 ? vec3(.58, .53, .64) : vec3(.74, .6, .48);
    base = office ? vec3(.4, .4, .52) : old ? vec3(.62, .52, .5) : tone;
    base *= .82 + .3 * hash(vec3(seed * 5., 1., 2.));
    glow = windows(wall.xy, wall.zw, seed, power, data.w, office, glass);
    base = mix(base, vec3(.05, .05, .11), glass * .9);
  } else if (look == TILES) {
    base = fract(seed * 7.3) < .68 ? vec3(.42, .17, .13) : vec3(.3, .23, .22);
    if (data.z > 1.5) base = vec3(.33, .28, .28);
    base *= .8 + .4 * fract(seed * 31.);
  } else if (look == TREE) {
    base = mix(vec3(.07, .15, .13), vec3(.2, .17, .13), seed * seed) * (.55 + .6 * n.y) * (.7 + .6 * texture(noise, point.xz * .3 + point.y * .2).r);
  } else if (look == ROOF) base = vec3(.3, .27, .26);
  else if (look == KEEP) {
    base = vec3(.6, .5, .48);
    glow = windows(wall.xy, wall.zw, .37, 1., 0., false, glass);
    base = mix(base, vec3(.05, .05, .11), glass);
  } else if (look == DECK) {
    float ring = smoothstep(.12, .3, wall.y / wall.w) * fall(.7, .95, wall.y / wall.w);
    glow = lamp * ring * 1.5;
  } else if (look == LAMP) glow = lamp * 2.;
  else if (look == BEACON) glow = vec3(3.2, .25, .2) * (.35 + .65 * smoothstep(-.2, .8, sin(time * 2.2)));
  else if (look == LANTERN) glow = vec3(.8, .92, 1.) * 6. * power;
  else if (look == STONE) base = vec3(.5, .47, .55);
  else if (look == PLATE) {
    vec2 edge = wall.zw * .5 - abs(wall.xy);
    float brink = min(edge.x, edge.y), soft = fwidth(brink) + .01;
    float yard = smoothstep(2.5, 2.7, brink);
    float grit = texture(noise, point.xz * .21).r;
    base = mix(mix(vec3(.3, .27, .36), vec3(.44, .43, .56), data.z), vec3(.13, .19, .16), yard * .8) * (.8 + .4 * grit);
    // A renewed plate shows a clean, bright kerb.
    float kerb = fall(.16 - soft, .16 + soft, abs(brink - .2));
    base = mix(base, vec3(.62, .62, .78), kerb * (.35 + .5 * data.z));
    glow = vec3(.62, .72, 1.) * kerb * data.z * .28;
    if (seed > .5) {
      // Layers of the platform, each with its own drawing in light
      vec2 q = wall.xy;
      float w, within = fall(4.5, 4.7, abs(q.x));
      if (seed < 1.5) { // deliveries under way
        w = min(abs(abs(q.y) - 1.2), abs(q.y));
        float dash = abs(fract(q.x / 2.4 - time * .3 + step(.6, abs(q.y)) * .45) - .5);
        within *= fall(.26, .3, dash);
      } else if (seed < 2.5) // a pulse
        w = abs(q.y + 1.9 * exp(-pow(q.x + .3, 2.) * 3.) - 1.5 * exp(-pow(q.x - .6, 2.) * 4.)) * .7;
      else if (seed < 3.5) { // the wheel
        float r = length(q), spoke = abs(fract(atan(q.y, q.x) / 6.2832 * 7.) - .5) * r * .9;
        w = min(min(abs(r - 2.3), abs(r - .7)), r > .7 && r < 3. ? spoke : 9.);
      } else { // accounts and networks
        vec2 g = abs(fract(q / 1.5 + .5) - .5) * 1.5;
        w = min(g.x, g.y); within *= fall(3.7, 3.8, abs(q.y));
      }
      float aa = min(length(fwidth(q)), .12);
      base = vec3(.2, .22, .38);
      glow += mix(vec3(.4, .5, .95), vec3(.8, .9, 1.), power) * fall(.05, .05 + aa * 1.2, w) * within * (.35 + 1.1 * power);
      base = mix(base, vec3(.34, .38, .62), power * .6);
      glow += vec3(.62, .72, 1.) * kerb * power * .5;
    }
    ground = 1.;
  } else if (look == RIM) glow = vec3(.42, .62, 1.) * data.z * .42, base = mix(vec3(.2, .17, .28), vec3(.42, .42, .58), data.z) * (wall.y > 0. ? 1. : .9);
  else if (look == HILL) {
    float grit = texture(noise, point.xz * .023).g;
    base = mix(vec3(.07, .11, .12), vec3(.13, .13, .15), grit);
    // Vineyards on the left slope, they do reach into the town.
    float rows = .5 + .5 * sin((point.y * 1.1 + point.x * .12) * 6.2832 * .9);
    float yard = smoothstep(.45, .6, texture(noise, point.xz * .011 + .3).b) * smoothstep(1.5, 3., point.y - ${GROUND}) * fall(5., 7., point.y - ${GROUND});
    base = mix(base, mix(vec3(.09, .1, .09), vec3(.2, .19, .15), rows), yard * .8);
    ground = 1.;
  }

  // The town lies in the light of the sky, darker between tall houses.
  vec2 out_ = town(point.xz + n.xz * .8);
  float canyon = texture(heights, out_).r;
  float open = 1. - clamp((canyon - max(point.y, 0.) * .85) * .24, 0., .72);
  float up = n.y * .5 + .5;
  vec3 light = mix(below, above, up) * open;
  float facing = dot(n, sunward);
  light += sun * smoothstep(-.1, .9, facing) * mix(.35, 1., open);
  light += sun * .35 * pow(1. - max(dot(n, seen), 0.), 4.) * max(0., dot(-seen, sunward)) * open; // rim
  // Light from windows, lamps and lanterns pools in the lanes and climbs the walls a little.
  vec3 pool = texture(lights, town(point.xz + n.xz * .55)).rgb;
  light += pool * exp(-max(point.y - .1, 0.) * .85) * (ground > .5 ? 1.25 : look == TILES ? .1 : .9);

  // A service that is down
  float beat = alarm * (.65 + .35 * sin(time * 7.));
  if (alarm > 0.) {
    // Dark walls below roofs that pulse red
    base = mix(base, look == TILES ? vec3(.8, .13, .1) : base * vec3(.42, .26, .34), alarm);
    glow += vec3(1., .13, .08) * beat * (look == TILES ? .32 : .16 + .9 * glass);
  }
  vec3 color = base * light + glow * 1.7;
  if (glass > 0.) color += glass * mix(above, sun, .3) * pow(1. - abs(dot(n, seen)), 3.) * .5;
  color = mix(color, haze, smoothstep(reach, reach * 1.9, away) * .75);
  o = vec4(color, away);
}`;

export const SKY = `${HEAD}
in vec2 uv; out vec4 o;
uniform vec3 sky0, sky1, sky2, sky3, sun; uniform vec2 sunAt; uniform float aspect, ridge, stars, time, bare;
uniform sampler2D noise;
void main() {
  if (bare > .5) { o = vec4(0., 0., 0., 1000.); return; }
  float h = clamp((uv.y - ridge) / (1. - ridge), 0., 1.);
  vec2 d = (uv - sunAt) * vec2(aspect, 1.);
  // Gold only where the sun went down. In wide pictures the headline stands left of it, so night comes sooner there.
  if (d.x < 0.) d.x *= mix(1., 2.2, smoothstep(.9, 1.25, aspect));
  vec3 low = mix(sky1 * .9, sky0, exp(-d.x * d.x * 1.4));
  vec3 c = mix(low, sky1, smoothstep(0., .28, h)); c = mix(c, sky2, smoothstep(.16, .62, h)); c = mix(c, sky3, smoothstep(.5, 1., h));
  c *= mix(.26, 1., exp(-d.x * d.x * 1.1));
  c += sun * .5 * exp(-dot(d, d) * vec3(5., 7., 9.)) + sun * .3 * exp(-length(d * vec2(.6, 1.8)) * 4.5);
  // Thin bands of cloud, lit from below
  vec2 q = vec2(uv.x * aspect * .42 + time * .0012, uv.y * 3.4 + uv.x * .25);
  q += (texture(noise, uv * vec2(aspect, 1.) * .31).b - .5) * vec2(.5, .35);
  float cloud = texture(noise, q).r * .6 + texture(noise, q * vec2(2.1, 2.7) + .37).g * .4;
  cloud = smoothstep(.46, .72, cloud) * fall(.4, 1., h) * smoothstep(-.05, .15, h);
  c = mix(c, c * .8 + sky1 * .22 + sun * .12, cloud * .7);
  vec2 cell = floor(gl_FragCoord.xy / 2.);
  float s = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  c += step(.9993, s) * stars * smoothstep(.45, 1., h) * (.5 + .5 * sin(time + s * 9e4));
  o = vec4(c, 1000.);
}`;

/* Maps of the town, seen from above */

// How high the houses stand
export const FOOTPRINT = `${HEAD}
layout(location = 0) in vec2 corner; layout(location = 2) in vec4 at; layout(location = 3) in vec4 size; layout(location = 4) in vec4 info;
out float top;
void main() {
  vec2 p = corner * size.xz * .5; float c = cos(at.w), s = sin(at.w);
  top = at.y + size.y + size.w * .5;
  gl_Position = vec4((vec2(p.x * c + p.y * s, p.y * c - p.x * s) + at.xz) / ${(TOWN / 2).toFixed(1)}, 0., 1.);
}`;
export const HEIGHT = `${HEAD}in float top; out vec4 o; void main() { o = vec4(top, 0., 0., 1.); }`;
export const BLUR = `${HEAD}in vec2 uv; out vec4 o; uniform sampler2D source; uniform vec2 along;
void main() { vec4 c = texture(source, uv) * .2; for (int i = 1; i < 5; i++) c += (texture(source, uv + along * float(i)) + texture(source, uv - along * float(i))) * (.18 - float(i) * .032); o = c; }`;

// A warm pool around every house with light in it
export const HALO = `${HEAD}
layout(location = 0) in vec2 corner; layout(location = 2) in vec4 at; layout(location = 3) in vec4 size; layout(location = 4) in vec4 info;
out vec2 q; out float power; flat out float alarm;
void main() {
  q = corner; alarm = step(1., size.y) * info.w; power = info.y * (.6 + .6 * fract(info.x * 13.)) * step(1., size.y) / (1. + max(at.y, 0.) * .5);
  gl_Position = vec4((at.xz + corner * 3.4) / ${(TOWN / 2).toFixed(1)}, 0., 1.);
}`;
export const HALO_LIGHT = `${HEAD}in vec2 q; in float power; flat in float alarm; out vec4 o; uniform vec3 lamp; uniform float lit, time;
void main() { float r = dot(q, q); vec3 c = lamp * power * lit * .62 + vec3(1.5, .16, .1) * alarm * (.65 + .35 * sin(time * 7.)); o = vec4(c * max(0., exp(-r * 3.6) - .027), 1.); }`;

// Lanterns leave a trail that fades: the record of what they did.
export const TRAIL = `${HEAD}${MAPS}
in vec2 uv; out vec4 o; uniform sampler2D source; uniform vec4 step0, step1, step2, glow; uniform float keep;
float line(vec4 s, vec2 p) { vec2 d = s.zw - s.xy, q = p - s.xy; float t = clamp(dot(q, d) / max(dot(d, d), 1e-5), 0., 1.); q -= d * t; return dot(q, q); }
void main() {
  vec2 p = (uv - .5) * ${TOWN.toFixed(1)};
  vec3 r = vec3(line(step0, p), line(step1, p), line(step2, p));
  float old = texture(source, uv).r;
  float trail = max(old * keep, dot(exp(-r * 3.) * .8, step(.01, glow.xyz)));
  float pool = dot(exp(-r * .28) * 1.1 + exp(-r * 1.4) * 1.4, glow.xyz);
  o = vec4(trail, pool, 0., 1.);
}`;
export const TRAIL_LIGHT = `${HEAD}in vec2 uv; out vec4 o; uniform sampler2D source; uniform float shown;
void main() { vec2 t = texture(source, uv).rg; o = vec4(vec3(.5, .74, 1.) * (t.x * 1.15 * shown + t.y), 1.); }`;

/* Mist: a small fluid simulation on the valley floor. The pointer, sinking plates and lanterns stir it. */

const FLUID = `${HEAD}${MAPS}
in vec2 uv; out vec4 o; uniform vec2 px;
`;
export const PUSH = `${FLUID}uniform sampler2D source; uniform vec4 stir; uniform vec2 force;
void main() { vec2 d = uv - stir.xy; float r = dot(d, d) / (stir.z * stir.z), g = exp(-r);
  o = texture(source, uv) + vec4(force * g + d / stir.z * g * stir.w, 0., 0.); }`;
export const DIVERGENCE = `${FLUID}uniform sampler2D flow;
void main() { o = vec4(.5 * (texture(flow, uv + vec2(px.x, 0)).x - texture(flow, uv - vec2(px.x, 0)).x + texture(flow, uv + vec2(0, px.y)).y - texture(flow, uv - vec2(0, px.y)).y)); }`;
export const PRESSURE = `${FLUID}uniform sampler2D pressure, divergence;
void main() { o = vec4((texture(pressure, uv + vec2(px.x, 0)).x + texture(pressure, uv - vec2(px.x, 0)).x + texture(pressure, uv + vec2(0, px.y)).x + texture(pressure, uv - vec2(0, px.y)).x - texture(divergence, uv).x) * .25); }`;
export const PROJECT = `${FLUID}uniform sampler2D pressure, flow;
void main() { o = vec4(texture(flow, uv).xy - .5 * vec2(texture(pressure, uv + vec2(px.x, 0)).x - texture(pressure, uv - vec2(px.x, 0)).x, texture(pressure, uv + vec2(0, px.y)).x - texture(pressure, uv - vec2(0, px.y)).x), 0., 1.); }`;
export const CARRY = `${FLUID}uniform sampler2D source, flow, noise; uniform float dt, keep, time;
void main() { vec2 q = uv - dt * texture(flow, uv).xy; vec2 wind = texture(noise, uv * 1.7 + time * .004).rg - .5;
  o = vec4(texture(source, q).xy * keep + wind * dt * .012, 0., 1.); }`;
// The mist drifts with the flow and slowly fills its places again: thin in town, thick around it.
export const DRIFT = `${FLUID}uniform sampler2D source, flow; uniform vec4 stir; uniform float dt, fill;
void main() {
  float d = texture(source, uv - dt * texture(flow, uv).xy).x;
  vec2 p = (uv - .5) * ${VALLEY.toFixed(1)} + vec2(${VALLEY_AT.map((n) => n.toFixed(1))});
  p -= vec2(-2., 4.);
  p = vec2(p.x * .896 - p.y * .444, p.y * .896 + p.x * .444);
  vec2 rim = abs(p) - vec2(24., 19.);
  float around = smoothstep(-4., 9., length(max(rim, 0.)) + min(max(rim.x, rim.y), 0.));
  float rest = mix(.16, 1., around);
  d = mix(d, rest, fill);
  vec2 s = uv - stir.xy; d *= 1. - .6 * stir.w * exp(-dot(s, s) / (stir.z * stir.z * 1.4));
  o = vec4(d, 0., 0., 1.);
}`;

export const FOG = `${HEAD}${MAPS}
in vec2 uv; out vec4 o;
uniform sampler2D scene, mist, lights, noise; uniform vec3 eye, forward, right, up, veil, sun; uniform vec2 shift, sunAt; uniform float time, thick, reach;
void main() {
  vec2 q = uv * 2. - 1. + shift;
  vec3 ray = normalize(forward + right * q.x + up * q.y);
  float away = texture(scene, uv).a, floor_ = ${GROUND.toFixed(2)}, top = floor_ + ${MIST.toFixed(2)};
  if (ray.y > -.01 || away > 900.) { o = vec4(0., 0., 0., 1.); return; }
  float near = (top - eye.y) / ray.y, far = min((floor_ - eye.y) / ray.y, away);
  if (far <= near) { o = vec4(0., 0., 0., 1.); return; }
  const int STEPS = 9;
  float stride = (far - near) / float(STEPS), through = 1.;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec3 sum = vec3(0.);
  float glare = exp(-length((uv - sunAt) * vec2(1.6, 1.)) * 2.);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = eye + ray * (near + stride * (float(i) + jitter));
    float h = (p.y - floor_) / ${MIST.toFixed(2)};
    float d = texture(mist, valley(p.xz)).x;
    float curl = texture(noise, p.xz * .017 + vec2(time * .0035, h * .2)).r * .65 + texture(noise, p.xz * .053 - vec2(time * .006, h * .4)).g * .35;
    d *= smoothstep(.27, .68, curl + d * .13) * exp(-h * 2.3) * (1. - h) * thick * fall(reach * 1.25, reach * 1.65, near);
    float a = 1. - exp(-d * stride);
    vec3 c = veil * (.75 + .5 * curl) + sun * glare * .5 + texture(lights, town(p.xz)).rgb * exp(-h * 1.6) * 1.1;
    sum += through * a * c; through *= 1. - a;
  }
  o = vec4(sum, through);
}`;

/* Picture */

export const DOWN = `${HEAD}in vec2 uv; out vec4 o; uniform sampler2D source; uniform vec2 px;
void main() {
  vec3 c = texture(source, uv).rgb * 4.;
  for (int i = 0; i < 4; i++) { vec2 s = vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.); c += min(texture(source, uv + s * px).rgb, 8.); }
  o = vec4(c / 8., 1.);
}`;
export const UP = `${HEAD}in vec2 uv; out vec4 o; uniform sampler2D source, wider; uniform vec2 px;
void main() {
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) { vec2 s = vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.); c += texture(wider, uv + s * px * .5).rgb; }
  o = vec4(mix(texture(source, uv).rgb, c * .25, .62), 1.);
}`;
export const PICTURE = `${HEAD}in vec2 uv; out vec4 o; uniform sampler2D scene, fog, bloom, soft; uniform float focus, bare; uniform vec2 px;
void main() {
  vec4 s = texture(scene, uv), f = vec4(0.);
  // The mist has half the resolution. Take it from neighbours at the same distance, or edges would glow.
  float sum = 0.;
  for (int i = 0; i < 9; i++) {
    vec2 at = uv + (vec2(i / 3, i % 3) - 1.) * px;
    float w = 1. / (.15 + abs(texture(scene, at).a - s.a)); f += texture(fog, at) * w; sum += w;
  }
  f /= sum;
  // Like a photo of a model: sharp in the town, softer right in front
  float blur = fall(0., .2, uv.y) * focus;
  vec3 c = mix(s.rgb, texture(soft, uv).rgb, blur * .85) * f.a + f.rgb;
  c = mix(c, texture(bloom, uv).rgb * f.a + f.rgb * .5, .13) + texture(bloom, uv).rgb * .05;
  c *= 1.15;
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
  // A bare stage has no sky: there the page shows through, with the glow on top.
  o = vec4(c + grain / 255. * 1.5, bare > .5 ? clamp((1000. - s.a) / 850., 0., 1.) : 1.);
}`;
