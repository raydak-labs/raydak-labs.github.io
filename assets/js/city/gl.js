// A few helpers around WebGL2, shared by the city and the smoke.

export const HEAD = `#version 300 es
precision highp float;
float fall(float low, float high, float x) { return 1. - smoothstep(low, high, x); }
`;

// One triangle that covers the whole target. "uv" runs from 0 to 1.
export const SCREEN = `${HEAD}
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;

export function createToolkit(gl) {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };

  const link = (vertex, fragment) => {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    return { program, uniforms: {} };
  };

  // Asking for the link status blocks the main thread, so wait until the driver is done.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const ready = async (programs) => {
    for (const { program, uniforms } of programs) {
      do await new Promise((done) => setTimeout(done, 5));
      while (
        parallel &&
        !gl.isContextLost() &&
        !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
      );
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw new Error(
          [
            gl.getProgramInfoLog(program),
            ...gl
              .getAttachedShaders(program)
              .map((s) => gl.getShaderInfoLog(s)),
          ].join("\n"),
        );
      const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const { name, type } = gl.getActiveUniform(program, i);
        const location = gl.getUniformLocation(program, name);
        uniforms[name] = { type, location };
      }
    }
  };

  // Set the uniforms of a program from an object with the same names. Textures get their unit here.
  const use = ({ program, uniforms }, values) => {
    gl.useProgram(program);
    let unit = 0;
    for (const [name, { type, location }] of Object.entries(uniforms)) {
      const value = values[name];
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value.texture ?? value);
        gl.uniform1i(location, unit++);
      } else if (type === gl.FLOAT) gl.uniform1f(location, value);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, value);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, value);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(location, value);
      else gl.uniformMatrix4fv(location, false, value);
    }
  };

  const createTexture = (width, height, { format, data, type, wrap } = {}) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      format ?? gl.RGBA16F,
      width,
      height,
      0,
      gl.RGBA,
      type ?? gl.HALF_FLOAT,
      data ?? null,
    );
    const edge = wrap ?? gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge);
    return texture;
  };

  // A texture one can draw into.
  const createTarget = (width, height) => {
    const texture = createTexture(width, height);
    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0,
    );
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const free = () => {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(buffer);
    };
    return { texture, buffer, width, height, free };
  };

  // Two targets: read "front", write "back", then swap.
  const createField = (width, height) => {
    const field = {
      front: createTarget(width, height),
      back: createTarget(width, height),
      swap() {
        [field.front, field.back] = [field.back, field.front];
      },
      free() {
        field.front.free();
        field.back.free();
      },
      get texture() {
        return field.front.texture;
      },
    };
    return field;
  };

  const drawTo = (target) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer ?? null);
    gl.viewport(
      0,
      0,
      target?.width ?? gl.drawingBufferWidth,
      target?.height ?? gl.drawingBufferHeight,
    );
  };

  const empty = gl.createVertexArray();
  const pass = (program, target, values) => {
    use(program, values);
    drawTo(target?.back ?? target);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    target?.swap?.();
  };

  return {
    link,
    ready,
    use,
    createTexture,
    createTarget,
    createField,
    drawTo,
    pass,
  };
}
