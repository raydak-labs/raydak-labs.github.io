// Fog that the pointer pushes around: a small fluid simulation in WebGL2.
// The fog keeps drifting back into its resting shape, then the loop stops until the next input.
export async function createFog(canvas, options) {
  const o = Object.assign(
    { color: () => [1, 1, 1], band: () => [0.3, 0.25, 0.6], haze: 0.12, plume: 0.2, swirl: 14, idle: 4500, settle: 0.012 },
    options,
  );
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  gl.getExtension("OES_texture_float_linear");

  const vertex = `#version 300 es
  in vec2 p; out vec2 uv; void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;
  const head = `#version 300 es
  precision highp float; in vec2 uv; out vec4 o; uniform vec2 t; uniform float a;`;
  const noise = `
  float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float s=0.,w=.5; for(int i=0;i<4;i++){ s+=w*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; w*=.5; } return s; }`;
  const shaders = {
    push: `uniform sampler2D s; uniform vec2 at, dir; uniform float r;
      void main(){ vec2 d=uv-at; d.x*=a; o=texture(s,uv)+vec4(dir*exp(-dot(d,d)/r),0.,0.); }`,
    puff: `uniform sampler2D s; uniform vec2 at; uniform float r,g;
      void main(){ vec2 d=uv-at; d.x*=a; float v=texture(s,uv).x; o=vec4(min(v+g*exp(-dot(d,d)/r),1.4),0.,0.,1.); }`,
    curl: `uniform sampler2D v; void main(){ o=vec4(.5*(texture(v,uv+vec2(t.x,0)).y-texture(v,uv-vec2(t.x,0)).y
      -texture(v,uv+vec2(0,t.y)).x+texture(v,uv-vec2(0,t.y)).x)); }`,
    swirl: `uniform sampler2D v,c; uniform float k,dt; void main(){
      float L=abs(texture(c,uv-vec2(t.x,0)).x),R=abs(texture(c,uv+vec2(t.x,0)).x),B=abs(texture(c,uv-vec2(0,t.y)).x),T=abs(texture(c,uv+vec2(0,t.y)).x);
      vec2 f=vec2(T-B,L-R); f/=length(f)+1e-4; o=vec4(texture(v,uv).xy+f*k*texture(c,uv).x*dt,0.,1.); }`,
    div: `uniform sampler2D v; void main(){ o=vec4(.5*(texture(v,uv+vec2(t.x,0)).x-texture(v,uv-vec2(t.x,0)).x
      +texture(v,uv+vec2(0,t.y)).y-texture(v,uv-vec2(0,t.y)).y)); }`,
    solve: `uniform sampler2D p,d; void main(){ o=vec4((texture(p,uv+vec2(t.x,0)).x+texture(p,uv-vec2(t.x,0)).x
      +texture(p,uv+vec2(0,t.y)).x+texture(p,uv-vec2(0,t.y)).x-texture(d,uv).x)*.25); }`,
    grad: `uniform sampler2D p,v; void main(){ o=vec4(texture(v,uv).xy-.5*vec2(texture(p,uv+vec2(t.x,0)).x-texture(p,uv-vec2(t.x,0)).x,
      texture(p,uv+vec2(0,t.y)).x-texture(p,uv-vec2(0,t.y)).x),0.,1.); }`,
    carry: `uniform sampler2D v; uniform float dt,keep; void main(){ o=texture(v,uv-dt*t*texture(v,uv).xy)*keep; }`,
    fog: noise + `uniform sampler2D s,v; uniform vec2 vt; uniform vec3 band; uniform float dt,time,settle,haze,shift,scroll;
      void main(){ vec2 q=uv-dt*vt*texture(v,uv).xy; q.y-=shift;
        vec2 w=vec2(uv.x*a,uv.y-scroll)*2.1; w.x+=time*.02;
        float f=fbm(w+vec2(fbm(w*.7+time*.015),fbm(w*.7+7.))*1.4);
        float b=exp(-pow((uv.y-band.x-(f-.5)*.12)/band.y,2.));
        float rest=smoothstep(.22,.78,f)*(b*band.z+haze);
        o=vec4(mix(texture(s,q).x,rest,settle),0.,0.,1.); }`,
    show: noise + `uniform sampler2D s; uniform vec3 tint;
      void main(){ float d=texture(s,uv).x; d=1.-exp(-1.5*d); d+=(h(gl_FragCoord.xy)-.5)/255.; o=vec4(tint*d,d); }`,
  };
  const compile = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, vertex);
  const programs = {};
  for (const name in shaders) {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, head + shaders[name]));
    gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    programs[name] = { p, u: {} };
  }
  // Asking for the link status blocks the main thread, so wait until the driver is done.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  for (const name in programs) {
    const { p, u } = programs[name];
    while (parallel && !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)) await new Promise((done) => setTimeout(done, 30));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const info = gl.getActiveUniform(p, i);
      u[info.name] = [gl.getUniformLocation(p, info.name), info.type];
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const buffer = (w, h) => {
    const make = () => {
      const tex = gl.createTexture(), fbo = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { tex, fbo };
    };
    let a = make(), b = make();
    return { w, h, t: [1 / w, 1 / h], get read() { return a.tex; }, get write() { return b.fbo; }, swap() { [a, b] = [b, a]; },
      free() { for (const x of [a, b]) { gl.deleteTexture(x.tex); gl.deleteFramebuffer(x.fbo); } } };
  };
  const run = (name, target, values) => {
    const { p, u } = programs[name];
    gl.useProgram(p);
    let unit = 0;
    for (const k in values) {
      if (!u[k]) continue;
      const [loc, type] = u[k], v = values[k];
      if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(loc, unit++); }
      else if (type === gl.FLOAT) gl.uniform1f(loc, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v);
      else gl.uniform3fv(loc, v);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.write : null);
    gl.viewport(0, 0, target ? target.w : canvas.width, target ? target.h : canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (target) target.swap();
  };

  let vel, prs, dvg, crl, fog, aspect = 1, width = 0, height = 0;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    // A collapsing mobile address bar must not restart the fog.
    if (fog && w === width && Math.abs(h - height) < 140) return;
    width = w; height = h; aspect = w / h;
    canvas.width = Math.round(w / 2); canvas.height = Math.round(h / 2);
    for (const b of [vel, prs, dvg, crl, fog]) if (b) b.free();
    const side = (n) => (aspect > 1 ? [Math.round(n * aspect), n] : [n, Math.round(n / aspect)]);
    vel = buffer(...side(96)); prs = buffer(...side(96)); dvg = buffer(...side(96)); crl = buffer(...side(96)); fog = buffer(...side(240));
    for (let i = 0; i < 2; i++) step(1 / 60, 1);
  };
  let time = 20, scroll = scrollY, pending = [], last = 0, until = 0, frame = 0;
  const step = (dt, settle = o.settle) => {
    const base = { a: aspect, t: vel.t, dt };
    for (const m of pending.splice(0)) {
      run("push", vel, { ...base, s: vel.read, at: m.at, dir: m.dir, r: 0.004 });
      if (m.puff) run("puff", fog, { ...base, s: fog.read, at: m.at, r: 0.0035, g: m.puff });
    }
    run("curl", crl, { ...base, v: vel.read });
    run("swirl", vel, { ...base, v: vel.read, c: crl.read, k: o.swirl });
    run("div", dvg, { ...base, v: vel.read });
    for (let i = 0; i < 10; i++) run("solve", prs, { ...base, p: prs.read, d: dvg.read });
    run("grad", vel, { ...base, p: prs.read, v: vel.read });
    run("carry", vel, { ...base, v: vel.read, keep: 0.988 });
    const y = scrollY, shift = (y - scroll) / height;
    scroll = y; time += dt;
    run("fog", fog, { ...base, s: fog.read, v: vel.read, vt: vel.t, band: o.band(y, height), time, settle: Math.abs(shift) > 0.6 ? 1 : settle, haze: o.haze, shift, scroll: y / height });
    run("show", null, { s: fog.read, tint: o.color(y, height) });
  };
  const loop = (now) => {
    // Slow down towards the end instead of stopping dead.
    const ease = Math.min(1, Math.max(0, (until - now) / 1500));
    step(Math.min((now - last) / 1000, 1 / 30) * ease);
    last = now;
    frame = ease > 0 ? requestAnimationFrame(loop) : 0;
  };
  const wake = () => {
    until = performance.now() + o.idle;
    if (!frame && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); }
  };
  let px = null;
  const move = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = 1 - (e.clientY - r.top) / r.height;
    if (px) {
      const dx = x - px[0], dy = y - px[1], speed = Math.hypot(dx * aspect, dy);
      if (speed > 0.0008 && pending.length < 6) {
        const k = 2600 * Math.min(1, 0.06 / speed);
        pending.push({ at: [x, y], dir: [dx * aspect * k, dy * k], puff: Math.min(speed * 5, 1) * o.plume });
        wake();
      }
    }
    px = [x, y];
  };
  resize();
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  new ResizeObserver(() => { resize(); if (still.matches) step(0, 1); else wake(); }).observe(canvas);
  addEventListener("scroll", () => { if (still.matches) step(0, 1); else wake(); }, { passive: true });
  if (!still.matches) {
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerdown", (e) => { px = null; move(e); }, { passive: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else wake(); });
    wake();
  }
  canvas.addEventListener("webglcontextlost", () => { cancelAnimationFrame(frame); canvas.hidden = true; });
  return {
    puff(x, y) {
      if (still.matches) return;
      for (let i = 0; i < 5; i++) pending.push({ at: [x + (i - 2) * 0.012, y], dir: [(i - 2) * 40, 110], puff: 0.45 });
      wake();
    },
  };
}
