/* The foil is printed on the paper mesh. The collar, knot and ribbons are separate surfaces. */
const ToonCracker = (() => {
  const tau = Math.PI * 2;
  const join = 1.94;
  const tie = 2.40;
  const extent = 3.06;
  const profile = [
    [join, .465, 0], [2.08, .389, .024], [2.27, .244, .023],
    [2.39, .202, .012], [2.51, .239, .035], [2.74, .390, .062],
    [2.93, .493, .073], [extent, .516, .082]
  ];

  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sub = (a, b) => a.map((value, i) => value - b[i]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => a.map(value => value / (Math.hypot(...a) || 1));
  const ring = (x, r, a) => [x, Math.sin(a) * r, Math.cos(a) * r];

  function shoulder(x) {
    const t = clamp((Math.abs(x) - 1.53) / (join - 1.53), 0, 1);
    return .598 - .133 * t * t;
  }

  function paperRadius(x, a) {
    const distance = Math.abs(x);
    if (distance <= join) return shoulder(x);
    // The fold profile is rounded between its measured cross-sections.
    const right = profile.findIndex(([position]) => position >= distance);
    if (right < 1) return paperRadius(extent, a);
    const [x0, r0, pleat0] = profile[right - 1];
    const [x1, r1, pleat1] = profile[right];
    const prev = profile[Math.max(0, right - 2)];
    const next = profile[Math.min(profile.length - 1, right + 1)];
    const t = (distance - x0) / (x1 - x0);
    const k0 = (r1 - prev[1]) / (x1 - prev[0]) * (x1 - x0);
    const k1 = (next[1] - r0) / (next[0] - x0) * (x1 - x0);
    const t2 = t * t, t3 = t2 * t;
    const r = (2 * t3 - 3 * t2 + 1) * r0 + (t3 - 2 * t2 + t) * k0
      + (-2 * t3 + 3 * t2) * r1 + (t3 - t2) * k1;
    const fold = .53 * Math.cos(9 * a + .39 * t) + .21 * Math.cos(18 * a + .8) + .19 * Math.sin(4 * a + distance);
    return r + mix(pleat0, pleat1, t) * fold;
  }

  function tear(a) {
    return .103 * Math.sin(5 * a + .6) + .063 * Math.cos(9 * a - .7) + .048 * Math.sin(14 * a);
  }

  function buildMesh(half) {
    const data = [];
    function surface(point, rows, columns, material, flip = false) {
      const grid = [];
      const eps = .0008;
      for (let i = 0; i <= rows; i++) {
        for (let j = 0; j <= columns; j++) {
          const u = i / rows, v = j / columns;
          const p = point(u, v);
          const du = sub(point(Math.min(1, u + eps), v), point(Math.max(0, u - eps), v));
          const dv = sub(point(u, Math.min(1, v + eps)), point(u, Math.max(0, v - eps)));
          const normal = unit(cross(du, dv)).map(value => flip ? -value : value);
          grid.push([...p, ...normal, material, v]);
        }
      }
      const row = columns + 1;
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < columns; j++) {
          const a = i * row + j, b = a + row, c = b + 1, d = a + 1;
          const indices = flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
          for (const index of indices) data.push(...grid[index]);
        }
      }
    }

    function solidRibbon(point, rows, columns, material, thickness, flip) {
      const epsilon = .0015;
      function facePoint(u, v, side) {
        const p = point(u, v);
        const du = sub(point(clamp(u + epsilon, 0, 1), v), point(clamp(u - epsilon, 0, 1), v));
        const dv = sub(point(u, clamp(v + epsilon, 0, 1)), point(u, clamp(v - epsilon, 0, 1)));
        const normal = unit(cross(du, dv));
        const depth = thickness * side * (flip ? -1 : 1) * (.79 + .21 * Math.sin(Math.PI * v));
        return p.map((value, i) => value + depth * normal[i]);
      }

      surface((u, v) => facePoint(u, v, 1), rows, columns, material, flip);
      surface((u, v) => facePoint(u, v, -1), rows, columns, material, !flip);
      surface((u, t) => facePoint(u, 0, 2 * t - 1), rows, 2, material, !flip);
      surface((u, t) => facePoint(u, 1, 2 * t - 1), rows, 2, material, flip);
      surface((v, t) => facePoint(0, v, 2 * t - 1), columns, 2, material, flip);
      surface((v, t) => facePoint(1, v, 2 * t - 1), columns, 2, material, !flip);
    }

    const tearX = a => tear(a) + half * .025;
    surface((u, v) => {
      const a = v * tau;
      const x = mix(half > 0 ? tearX(a) : -join, half < 0 ? tearX(a) : join, u);
      return ring(x, shoulder(x), a);
    }, 44, 64, 0);

    if (half) {
      surface((u, v) => {
        const a = v * tau;
        return ring(tearX(a) + half * .019 * u, shoulder(tearX(a)) - .038 * u, a);
      }, 2, 64, 3, half > 0);
      surface((u, v) => {
        const a = v * tau;
        const x = mix(tearX(a) + half * .019, half * 1.08, u);
        return ring(x, mix(shoulder(tearX(a)) - .038, .478, u), a);
      }, 12, 64, 4, half > 0);
      surface((u, v) => ring(half * 1.08, mix(.002, .478, u), v * tau), 3, 64, 4, half > 0);
    }

    for (const end of half ? [half] : [-1, 1]) {
      function endPoint(u, a) {
        const x = mix(join, extent, u);
        const unevenEdge = .045 * (u ** 6) * (Math.cos(3 * a + .4) + .40 * Math.sin(7 * a));
        return [end * (x + unevenEdge), paperRadius(x, a)];
      }
      surface((u, v) => {
        const a = v * tau, [x, r] = endPoint(u, a);
        return ring(x, r, a);
      }, 28, 72, 1, end < 0);
      surface((u, v) => {
        const a = v * tau, [x, r] = endPoint(mix(1, .80, u), a);
        return ring(x, r - .022, a);
      }, 7, 72, 4, end > 0);
      surface((u, v) => {
        const a = v * tau, [x, r] = endPoint(1, a);
        return ring(x, r - .022 * u, a);
      }, 2, 72, 3, end < 0);
      surface((u, v) => {
        const a = v * tau, [edge, radius] = endPoint(.80, a);
        return ring(mix(end * mix(join, extent, .80), edge, u), mix(.001, radius - .022, u), a);
      }, 3, 72, 4, end < 0);

      surface((u, v) => {
        const x = end * mix(tie - .076, tie + .076, u);
        const a = v * tau;
        return ring(x, paperRadius(x, a) + .016 + .012 * Math.sin(Math.PI * u), a);
      }, 6, 48, 2, end < 0);

      // Every vertex of the loose ribbon is on the outside of the paper envelope.
      // The knot meets the collar, and the loops and tails leave from its front face.
      function outside(x, y, z) {
        const a = Math.atan2(y, z);
        const safe = Math.max(...[-.026, 0, .026].map(d => paperRadius(x + d, a))) + .068;
        return [x, y, Math.max(z, Math.sqrt(Math.max(0, safe * safe - y * y)))];
      }

      function cubic(a, b, c, d, t) {
        const s = 1 - t;
        return a.map((n, i) => n * s ** 3 + 3 * b[i] * s ** 2 * t + 3 * c[i] * s * t ** 2 + d[i] * t ** 3);
      }

      for (const side of [-1, 1]) {
        const reach = side === end ? 1 : .77;
        const begin = [.023, -.052, .347];
        const far = [.66, -.205, .64];
        const finish = [.026, -.002, .35];
        const loop = u => u < .5
          ? cubic(begin, [.20, -.35, .43], [.65, -.47, .66], far, u * 2)
          : cubic(far, [.69, .02, .63], [.37, .105, .52], finish, u * 2 - 1);

        solidRibbon((u, v) => {
          const [x, y, z] = loop(u);
          const t = sub(loop(clamp(u + .002, 0, 1)), loop(clamp(u - .002, 0, 1)));
          const sideways = unit([-t[1], t[0], 0]);
          const width = (.041 + .037 * Math.sin(Math.PI * u)) * (2 * v - 1);
          const fold = .027 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u);
          return outside(end * tie + side * (reach * x + width * sideways[0]),
            y + width * sideways[1], z + width * .35 * Math.cos(tau * u) + fold);
        }, 42, 8, side < 0 ? 5 : 6, .024, side > 0);

        solidRibbon((u, v) => {
          const [x, y, z] = cubic([.038, .018, .347], [.106, .164, .49],
            [.13, .43, .58], [.39, side > 0 ? .66 : .57, .60], u);
          const width = mix(.055, .116, u);
          const edge = (v * 2 - 1) * width;
          const cut = Math.sin(Math.PI * v) * .112 * u ** 7;
          return outside(end * tie + side * (reach * x + edge), y - cut,
            z + .032 * Math.sin(Math.PI * v) - .065 * edge * u);
        }, 24, 10, side < 0 ? 7 : 8, .03, side < 0);
      }

      surface((u, v) => {
        const a = u * tau, b = (v - .5) * Math.PI;
        const soft = x => Math.sign(x) * Math.abs(x) ** .68;
        const r = soft(Math.cos(b));
        return [end * tie + .118 * soft(Math.cos(a)) * r,
          -.026 + .09 * soft(Math.sin(b)), .304 + .082 * soft(Math.sin(a)) * r];
      }, 24, 14, 9);
    }
    return new Float32Array(data);
  }

  const vertexSource = `
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec2 detail;
    uniform vec3 pose;
    uniform vec3 fit;
    uniform vec2 deform;
    varying vec3 local;
    varying vec3 n;
    varying vec2 ink;

    vec3 rotate(vec3 p) {
      float a = cos(pose.y), b = sin(pose.y);
      vec3 q = vec3(p.x, p.y * a - p.z * b, p.y * b + p.z * a);
      a = cos(pose.x); b = sin(pose.x);
      q = vec3(q.x * a - q.z * b, q.y, q.x * b + q.z * a);
      a = cos(pose.z); b = sin(pose.z);
      return vec3(q.x * a - q.y * b, q.x * b + q.y * a, q.z);
    }
    void main() {
      local = position;
      ink = detail;
      float narrow = 1.0 - deform.y * exp(-1.28 * position.x * position.x);
      float slope = 2.56 * position.x * (1.0 - narrow);
      vec3 corrected = vec3((normal.x - slope * dot(position.yz, normal.yz) / narrow) / deform.x, normal.yz / narrow);
      n = rotate(corrected);
      vec3 p = rotate(vec3((position.x - fit.z) * deform.x, position.yz * narrow));
      float w = 1.0 - .10 * p.z;
      gl_Position = vec4(p.x * fit.x, -p.y * fit.y, -.19 * p.z, w);
    }
  `;

  const fragmentSource = `
    precision mediump float;
    uniform float seconds;
    varying vec3 local;
    varying vec3 n;
    varying vec2 ink;
    void main() {
      vec3 normal = normalize(n);
      bool ribbon = (ink.x > 1.5 && ink.x < 2.5) || ink.x > 4.5;
      if (ribbon && normal.z < 0.0) normal = -normal;
      float light = dot(normal, normalize(vec3(-.25, -.53, .82)));
      float shading = .30 + .16 * smoothstep(-.17, -.07, light)
        + .20 * smoothstep(.29, .41, light) + .25 * smoothstep(.63, .78, light);
      float a = atan(local.y, local.z);
      float spiral = sin(6.283185 * local.x / .68 - a + .38);
      float glint = pow(.5 + .5 * cos(local.x * 2.3 - seconds * 1.2 + .6 * cos(a)), 7.0);
      vec3 hue = mix(vec3(.81, .89, 1.), vec3(1., .86, .94), .5 + .5 * sin(local.x * 1.9 - seconds * .8));
      vec3 metal = mix(vec3(.40, .46, .62), vec3(.91, .94, 1.), shading);
      metal = mix(metal, hue, .42 * glint * (.44 + .56 * shading));
      metal += .13 * pow(max(light, 0.), 18.);

      vec3 blue = mix(vec3(.063, .078, .225), vec3(.239, .292, .535), shading);
      if (ink.x < .5) {
        blue = mix(blue, metal, smoothstep(-.039, .039, spiral));
      } else if (ink.x < 1.5) {
        blue *= .86 + .15 * smoothstep(-.20, .40, cos(9.0 * a + .20));
      } else if (ribbon) {
        float selvedge = 1.0 - smoothstep(.055, .30, min(ink.y, 1.0 - ink.y));
        blue = mix(metal, vec3(.93, .945, .98), .22 * selvedge);
      } else if (ink.x < 3.5) {
        blue = mix(vec3(.23, .26, .41), vec3(.54, .58, .73), shading);
      } else {
        blue = mix(vec3(.055, .064, .14), vec3(.37, .40, .51), shading * .56);
      }
      gl_FragColor = vec4(blue, 1.);
    }
  `;

  const outlineVertex = `
    attribute vec2 corner;
    varying vec2 uv;
    void main() {
      uv = corner * .5 + .5;
      gl_Position = vec4(corner, 0., 1.);
    }
  `;
  const outlineFragment = `
    precision mediump float;
    uniform sampler2D image;
    uniform vec2 outsideOffset;
    varying vec2 uv;

    void main() {
      vec4 c = texture2D(image, uv);
      if (c.a > .5) {
        gl_FragColor = c;
        return;
      }

      float silhouette = 0.;
      for (int i = 0; i < 12; i++) {
        float angle = float(i) * .523599;
        vec2 direction = vec2(cos(angle), sin(angle));
        silhouette = max(silhouette, texture2D(image, uv + direction * outsideOffset).a);
      }
      vec3 white = vec3(.973, .972, .994);
      gl_FragColor = vec4(white * silhouette, silhouette);
    }
  `;

  const instances = new WeakMap();
  const meshes = new Map();

  function program(gl, vertex, fragment) {
    const result = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(result, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(result);
    if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(result));
    return result;
  }

  function createRenderer(canvas, half) {
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true });
    if (!gl) return null;
    const model = program(gl, vertexSource, fragmentSource);
    const present = program(gl, outlineVertex, outlineFragment);
    const vertices = gl.createBuffer();
    if (!meshes.has(half)) meshes.set(half, buildMesh(half));
    const mesh = meshes.get(half);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    const screen = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, screen);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const target = gl.createFramebuffer(), layer = gl.createTexture(), depth = gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D, layer);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, layer, 0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const loc = name => gl.getUniformLocation(model, name);
    const uniforms = { pose: loc("pose"), fit: loc("fit"), deform: loc("deform"), seconds: loc("seconds") };
    const attributes = [["position", 3, 0], ["normal", 3, 12], ["detail", 2, 24]].map(([name, count, offset]) =>
      [gl.getAttribLocation(model, name), count, offset]);
    const corner = gl.getAttribLocation(present, "corner");
    const outsideStroke = gl.getUniformLocation(present, "outsideOffset");
    let width = 0, height = 0;

    function draw(w, h, ratio, pose) {
      const nextWidth = Math.round(w * ratio), nextHeight = Math.round(h * ratio);
      if (nextWidth !== width || nextHeight !== height) {
        width = canvas.width = nextWidth;
        height = canvas.height = nextHeight;
        gl.bindTexture(gl.TEXTURE_2D, layer);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
      }
      const scale = half ? Math.min(w / 3.75, h / 2.85) : Math.min(w / 7.6, h / 4.1);
      gl.viewport(0, 0, width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(model);
      gl.uniform3f(uniforms.pose, pose.yaw, pose.turn, pose.roll);
      gl.uniform3f(uniforms.fit, 2 * scale / w, 2 * scale / h, half * 1.45);
      gl.uniform2f(uniforms.deform, pose.stretch, pose.pinch);
      gl.uniform1f(uniforms.seconds, pose.seconds % (5 * Math.PI));
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      for (const [index, count, offset] of attributes) {
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, count, gl.FLOAT, false, 32, offset);
      }
      gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 8);
      for (const [index] of attributes) gl.disableVertexAttribArray(index);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(present);
      const outline = Math.min(2.05, Math.max(.85, scale * .024)) * ratio;
      gl.uniform2f(outsideStroke, outline / width, outline / height);
      gl.bindBuffer(gl.ARRAY_BUFFER, screen);
      gl.enableVertexAttribArray(corner);
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(corner);
      return true;
    }
    return { gl, draw };
  }

  function prepare(canvas, half) {
    if (!instances.has(canvas)) {
      try {
        instances.set(canvas, createRenderer(canvas, half));
        canvas.addEventListener("webglcontextlost", event => event.preventDefault());
        canvas.addEventListener("webglcontextrestored", () => { instances.delete(canvas); });
      } catch {
        instances.set(canvas, null);
      }
    }
    return instances.get(canvas);
  }

  function draw(canvas, half, pose) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    const renderer = prepare(canvas, half);
    if (!renderer || renderer.gl.isContextLost()) return false;
    return renderer.draw(w, h, Math.min(Math.max(devicePixelRatio || 1, 1.55), 2), pose);
  }
  return { draw, prepare };
})();
