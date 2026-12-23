// A thin veil of smoke that follows the pointer: a small fluid simulation in WebGL2.
// It is decoration. Without WebGL2, or with reduced motion, there simply is no smoke.
const CAP = 0.42; // strongest opacity
const SECONDS = 4.5; // keeps moving this long after the last input, then stops drawing

const VERTEX = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const HEAD = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform vec2 px; uniform float aspect;
`;

const PASSES = {
  // Add velocity or smoke around a point.
  push: `uniform sampler2D s; uniform vec2 at, dir; void main() {
    vec2 d = uv - at; d.x *= aspect; o = texture(s, uv) + vec4(dir * exp(-dot(d, d) / .0008), 0., 0.); }`,
  puff: `uniform sampler2D s; uniform vec2 at; uniform float amount; void main() {
    vec2 d = uv - at; d.x *= aspect; o = vec4(min(texture(s, uv).x + amount * exp(-dot(d, d) / .00016), 1.4), 0., 0., 1.); }`,
  // Keep the flow free of sources and sinks, which is what makes it curl.
  divergence: `uniform sampler2D v; void main() {
    o = vec4(.5 * (texture(v, uv + vec2(px.x, 0)).x - texture(v, uv - vec2(px.x, 0)).x + texture(v, uv + vec2(0, px.y)).y - texture(v, uv - vec2(0, px.y)).y)); }`,
  pressure: `uniform sampler2D p, d; void main() {
    o = vec4((texture(p, uv + vec2(px.x, 0)).x + texture(p, uv - vec2(px.x, 0)).x + texture(p, uv + vec2(0, px.y)).x + texture(p, uv - vec2(0, px.y)).x - texture(d, uv).x) * .25); }`,
  project: `uniform sampler2D p, v; void main() {
    o = vec4(texture(v, uv).xy - .5 * vec2(texture(p, uv + vec2(px.x, 0)).x - texture(p, uv - vec2(px.x, 0)).x, texture(p, uv + vec2(0, px.y)).x - texture(p, uv - vec2(0, px.y)).x), 0., 1.); }`,
  // Move a field along the flow.
  carry: `uniform sampler2D s, v; uniform vec2 cell; uniform float dt, keep, shift; void main() {
    vec2 q = uv - dt * cell * texture(v, uv).xy; q.y -= shift; o = vec4(texture(s, q).xy * keep, 0., 1.); }`,
  // Draw mostly the edges of the smoke, so it reads as a veil and not as a cloud. "sky" holds the
  // screen heights between which the page itself is visible: tinted there, white on the evening sky.
  show: `uniform sampler2D s; uniform vec3 tint; uniform vec2 sky; uniform float cap;
    float noise(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main() {
      float d = texture(s, uv).x;
      vec2 g = vec2(texture(s, uv + vec2(px.x, 0)).x - texture(s, uv - vec2(px.x, 0)).x, texture(s, uv + vec2(0, px.y)).x - texture(s, uv - vec2(0, px.y)).x);
      bool page = uv.y < sky.x && uv.y > sky.y;
      float a = (1. - exp(-(length(g) * 2.2 + d * 1.1))) * cap * (page ? .8 : 1.);
      a = max(0., a + (noise(gl_FragCoord.xy) - .5) / 255.);
      if (page) a *= .55;
      o = vec4((page ? tint : vec3(1.)) * a, a); }`,
};

export async function createSmoke(canvas, { tint, sky, still }) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const programs = {};
  for (const [name, source] of Object.entries(PASSES)) {
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, HEAD + source));
    gl.bindAttribLocation(program, 0, "p");
    gl.linkProgram(program);
    programs[name] = { program, uniforms: {} };
  }
  // Asking for the link status blocks the main thread, so wait until the driver is done.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  for (const { program, uniforms } of Object.values(programs)) {
    while (
      parallel &&
      !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) &&
      !gl.isContextLost()
    ) {
      await new Promise((done) => setTimeout(done, 30));
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    for (
      let i = 0;
      i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      i++
    ) {
      const { name, type } = gl.getActiveUniform(program, i);
      uniforms[name] = { type, location: gl.getUniformLocation(program, name) };
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // Two textures per field: read one, write the other, swap.
  const createField = (width, height) => {
    const [front, back] = [0, 1].map(() => {
      const texture = gl.createTexture();
      const target = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA16F,
        width,
        height,
        0,
        gl.RGBA,
        gl.HALF_FLOAT,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        texture,
        0,
      );
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { texture, target };
    });
    const field = { width, height, front, back, px: [1 / width, 1 / height] };
    field.free = () => {
      for (const { texture, target } of [front, back]) {
        gl.deleteTexture(texture);
        gl.deleteFramebuffer(target);
      }
    };
    return field;
  };

  const run = (name, field, values) => {
    const { program, uniforms } = programs[name];
    gl.useProgram(program);
    let unit = 0;
    for (const [key, { type, location }] of Object.entries(uniforms)) {
      const value = values[key];
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value.front.texture);
        gl.uniform1i(location, unit++);
      } else if (type === gl.FLOAT) gl.uniform1f(location, value);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, value);
      else gl.uniform3fv(location, value);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, field ? field.back.target : null);
    gl.viewport(
      0,
      0,
      field ? field.width : canvas.width,
      field ? field.height : canvas.height,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (field) [field.front, field.back] = [field.back, field.front];
  };

  let fields = [];
  let velocity, pressure, divergence, smoke;
  let width = 0;
  let height = 0;
  let aspect = 1;
  const resize = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || (w === width && h === height)) return;
    [width, height, aspect] = [w, h, w / h];
    [canvas.width, canvas.height] = [w, h];
    fields.forEach((field) => field.free());
    const sized = (short) =>
      createField(
        ...(aspect > 1
          ? [Math.round(short * aspect), short]
          : [short, Math.round(short / aspect)]),
      );
    fields = [velocity, pressure, divergence, smoke] = [
      sized(128),
      sized(128),
      sized(128),
      sized(480),
    ];
  };

  let splats = [];
  let scroll = scrollY;
  const step = (dt) => {
    const flow = {
      aspect,
      dt,
      px: velocity.px,
      cell: velocity.px,
      v: velocity,
    };
    for (const { at, dir, amount } of splats) {
      run("push", velocity, { ...flow, s: velocity, at, dir });
      run("puff", smoke, { ...flow, s: smoke, at, amount });
    }
    splats = [];
    run("divergence", divergence, flow);
    for (let i = 0; i < 10; i++)
      run("pressure", pressure, { ...flow, p: pressure, d: divergence });
    run("project", velocity, { ...flow, p: pressure });
    run("carry", velocity, {
      ...flow,
      s: velocity,
      keep: Math.exp(-dt * 0.7),
      shift: 0,
    });
    const shift = (scrollY - scroll) / height; // smoke scrolls with the page
    scroll = scrollY;
    run("carry", smoke, {
      ...flow,
      s: smoke,
      keep: Math.exp(-dt * 0.85),
      shift,
    });
    run("show", null, {
      aspect,
      px: smoke.px,
      s: smoke,
      tint: tint(),
      cap: CAP,
      sky: sky().map((y) => 1 - (y - scrollY) / height),
    });
  };

  let frame = 0;
  let last = 0;
  let until = 0;
  const loop = (now) => {
    step(Math.min((now - last) / 1000, 1 / 30));
    last = now;
    if (now < until && !still.matches) frame = requestAnimationFrame(loop);
    else {
      frame = 0;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  };
  const wake = () => {
    until = performance.now() + SECONDS * 1000;
    if (frame || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };

  let previous = null;
  const move = ({ clientX, clientY, type }) => {
    if (still.matches) {
      previous = null;
      return;
    }
    const x = clientX / width;
    const y = 1 - clientY / height;
    if (previous && type === "pointermove" && splats.length < 6) {
      const dx = (x - previous[0]) * aspect;
      const dy = y - previous[1];
      const speed = Math.hypot(dx, dy);
      if (speed < 0.0008) return;
      const force = 1500 * Math.min(1, 0.06 / speed);
      // Swaying across the path breaks the trail into curls.
      const sway = Math.sin(performance.now() / 45) * 0.9;
      splats.push({
        at: [x, y],
        dir: [(dx - dy * sway) * force, (dy + dx * sway) * force],
        amount: Math.min(speed * 8, 1) * 0.6,
      });
      wake();
    }
    previous = [x, y];
  };

  resize();
  addEventListener("resize", resize);
  addEventListener("pointerdown", move, { passive: true });
  addEventListener("pointermove", move, { passive: true });
  addEventListener("scroll", () => frame && wake(), { passive: true });
  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    canvas.hidden = true;
  });
}
