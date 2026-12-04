/* eslint-disable no-undef */
// RENDERER
//
// Everything the three animations draw is a "segment": a stroke from
// (x0, y0) to (x1, y1) with a radius at each end. A dot is a segment of
// length 0, a square is a short segment with flat ends.
//
// Each frame the running animation adds its segments to `shapes` (one
// Float32Array) and the renderer draws all of them with a single WebGL call.
// Drawing them one by one with the 2D canvas cost about 5 ms of JavaScript
// per frame for animation 2; this way it is a small fraction of a millisecond.
// Without WebGL 2 the same list is drawn with the 2D canvas instead.
//
// A segment can also be soft (it fades out toward its outline, for glows and
// light) and can fade along its length (for trails). CAP_RING makes a ring
// instead: add(x, y, radius, any, any, half width, CAP_RING).

var CAP_ROUND = 0;
var CAP_BUTT = 1;
var CAP_SQUARE = 2;
var CAP_RING = 3;
var CAPS = { round: CAP_ROUND, butt: CAP_BUTT, square: CAP_SQUARE };

// canvas lineCap name -> cap
function capOf(lineCap) {
  return lineCap in CAPS ? CAPS[lineCap] : CAP_BUTT;
}

// floats per segment: x0 y0 r0 x1 y1 r1 cap red green blue alpha soft fade
var SEGMENT_FLOATS = 13;

var shapes = {
  data: new Float32Array(SEGMENT_FLOATS * 4096),
  count: 0,

  // color of the segments added next, each 0..1 (not premultiplied)
  red: 1,
  green: 1,
  blue: 1,
  alpha: 1,
  // of the segments added next: soft, 0 = a crisp outline, 1 = a glow that
  // fades from the middle to nothing at the outline (2 = fades faster);
  // fade, how much of the alpha is left at (x1, y1): 1 = all of it, 0 = none
  soft: 0,
  fade: 1,

  clear: function () {
    this.count = 0;
    this.soft = 0;
    this.fade = 1;
  },

  // any CSS color: "#b1e2fdff", "hsl(120, 100%, 50%)", "rgb(177,266,253)"
  setColor: function (css) {
    var c = parseColor(css);
    this.red = c[0];
    this.green = c[1];
    this.blue = c[2];
    this.alpha = c[3];
  },

  add: function (x0, y0, r0, x1, y1, r1, cap) {
    var i = this.count * SEGMENT_FLOATS;
    if (i + SEGMENT_FLOATS > this.data.length) {
      var bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    var d = this.data;
    d[i] = x0;
    d[i + 1] = y0;
    d[i + 2] = r0;
    d[i + 3] = x1;
    d[i + 4] = y1;
    d[i + 5] = r1;
    d[i + 6] = cap;
    d[i + 7] = this.red;
    d[i + 8] = this.green;
    d[i + 9] = this.blue;
    d[i + 10] = this.alpha;
    d[i + 11] = this.soft;
    d[i + 12] = this.fade;
    this.count++;
  },
};

// CSS color -> [red, green, blue, alpha], each 0..1. The browser does the
// parsing (a 2D context normalizes fillStyle to #rrggbb or rgba(...)).
var colorCache = new Map();
var colorProbe = null;

function parseColor(css) {
  var cached = colorCache.get(css);
  if (cached) {
    return cached;
  }
  if (!colorProbe) {
    colorProbe = document.createElement("canvas").getContext("2d");
  }
  colorProbe.fillStyle = "#000000";
  colorProbe.fillStyle = css;
  var s = colorProbe.fillStyle;
  var c;
  if (s.charAt(0) === "#") {
    c = [
      parseInt(s.slice(1, 3), 16) / 255,
      parseInt(s.slice(3, 5), 16) / 255,
      parseInt(s.slice(5, 7), 16) / 255,
      1,
    ];
  } else {
    var n = s.match(/[\d.]+/g) || [0, 0, 0];
    c = [n[0] / 255, n[1] / 255, n[2] / 255, n.length > 3 ? +n[3] : 1];
  }
  if (colorCache.size > 1000) {
    colorCache.clear();
  }
  colorCache.set(css, c);
  return c;
}

// WEBGL

var SEGMENT_VERTEX_SHADER = `
attribute vec2 a_corner;  // corner of the quad: (-1 | 1, -1 | 1)
attribute vec3 a_start;   // x0, y0, r0 in CSS pixels
attribute vec3 a_end;     // x1, y1, r1
attribute float a_cap;
attribute vec4 a_color;
attribute vec2 a_style;   // soft, fade

uniform vec2 u_size;      // canvas size in CSS pixels
uniform float u_dpr;      // device pixels per CSS pixel

varying vec2 v_pos;       // pixel position in the segment's own frame:
                          // x across, y along, start at (0, 0)
varying vec3 v_shape;     // r0, r1, length
varying float v_cap;
varying vec4 v_color;     // premultiplied
varying vec2 v_style;

float area(float r0, float r1, float len, float cap) {
  if (cap < 0.5) return len * (r0 + r1) + 1.5707963 * (r0 * r0 + r1 * r1);
  if (cap < 1.5) return len * (r0 + r1);
  return (len + r0 + r1) * (r0 + r1);
}

void main() {
  v_cap = a_cap;
  v_style = a_style;
  if (a_cap > 2.5) {
    // a ring around (x0, y0): radius r0, r1 wide on each side of it
    float halfWidth = max(a_end.z, 0.5 / u_dpr);
    float outer = a_start.z + halfWidth + 1.0 / u_dpr;
    v_pos = a_corner * outer;
    v_shape = vec3(a_start.z, halfWidth, 0.0);
    v_color = vec4(a_color.rgb * a_color.a, a_color.a);
    vec2 at = a_start.xy + v_pos;
    gl_Position = vec4(at / u_size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
    return;
  }

  vec2 d = a_end.xy - a_start.xy;
  float len = length(d);
  vec2 along = len > 0.0001 ? d / len : vec2(1.0, 0.0);
  vec2 across = vec2(-along.y, along.x);

  // Shapes thinner than a device pixel are drawn one device pixel wide with
  // a lower alpha, so they keep the brightness the 2D canvas gives them
  // instead of flickering or vanishing. The soft edge adds a fixed amount of
  // light to every shape (pi/12 px^2 for round ones, (pi + 4)/24 for boxes);
  // taking it out keeps tiny stars as bright as before, big ones don't notice.
  float minR = 0.5 / u_dpr;
  float r0 = max(a_start.z, minR);
  float r1 = max(a_end.z, minR);
  float edge = (a_cap < 0.5 ? 0.2617994 : 0.2975979) / (u_dpr * u_dpr);
  float drawn = area(r0, r1, len, a_cap) + edge;
  float fade = min(area(a_start.z, a_end.z, len, a_cap) / drawn, 1.0);

  // quad around the segment, with room for the anti-aliased edge
  float pad = max(r0, r1) + 1.0 / u_dpr;
  vec2 local = vec2(a_corner.x * pad, a_corner.y < 0.0 ? -pad : len + pad);
  vec2 pos = a_start.xy + across * local.x + along * local.y;

  v_pos = local;
  v_shape = vec3(r0, r1, len);
  float alpha = a_color.a * fade;
  v_color = vec4(a_color.rgb * alpha, alpha);
  gl_Position = vec4(pos / u_size * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}
`;

var SEGMENT_FRAGMENT_SHADER = `
precision highp float;

uniform float u_dpr;

varying vec2 v_pos;
varying vec3 v_shape;
varying float v_cap;
varying vec4 v_color;
varying vec2 v_style;

// distance to the outline of two circles joined by their tangents:
// radius r0 at (0, 0), radius r1 at (0, len)
float roundCone(vec2 p, float r0, float r1, float len) {
  vec2 q = vec2(abs(p.x), p.y);
  float dr = r0 - r1;
  if (len <= abs(dr)) {
    // one circle holds the other
    return min(length(q) - r0, length(q - vec2(0.0, len)) - r1);
  }
  float b = dr / len;
  float a = sqrt(1.0 - b * b);
  float k = dot(q, vec2(-b, a));
  if (k < 0.0) return length(q) - r0;
  if (k > a * len) return length(q - vec2(0.0, len)) - r1;
  return dot(q, vec2(a, b)) - r0;
}

// distance to a rectangle r wide on each side, from -ext to len + ext along
float box(vec2 p, float r, float len, float ext) {
  vec2 q = abs(p - vec2(0.0, len * 0.5)) - vec2(r, len * 0.5 + ext);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
}

void main() {
  float d;
  if (v_cap > 2.5) {
    d = abs(length(v_pos) - v_shape.x) - v_shape.y; // a ring
  } else if (v_cap < 0.5) {
    d = roundCone(v_pos, v_shape.x, v_shape.y, v_shape.z);
  } else {
    d = box(v_pos, v_shape.x, v_shape.z, v_cap > 1.5 ? v_shape.x : 0.0);
  }
  // coverage of the device pixel: 1 inside, 0 outside, a ramp across the edge
  float alpha = clamp(0.5 - d * u_dpr, 0.0, 1.0);
  // how far along the segment, 0 at the start, 1 at the end
  float t = v_shape.z > 0.0001 ? clamp(v_pos.y / v_shape.z, 0.0, 1.0) : 0.0;
  if (v_style.x > 0.0) {
    // soft: 0 at the outline, 1 on the middle line, raised to a power;
    // flat-ended pieces fade only across, so pieces in a row join seamlessly
    float r = v_cap > 2.5 ? v_shape.y : mix(v_shape.x, v_shape.y, t);
    float depth = v_cap > 0.5 && v_cap < 1.5 ? r - abs(v_pos.x) : -d;
    alpha *= pow(clamp(depth / r, 0.0, 1.0), 2.0 * v_style.x);
  }
  alpha *= mix(1.0, v_style.y, t);
  gl_FragColor = v_color * alpha;
}
`;

function compileProgram(gl, vertexSource, fragmentSource) {
  var program = gl.createProgram();
  [
    [gl.VERTEX_SHADER, vertexSource],
    [gl.FRAGMENT_SHADER, fragmentSource],
  ].forEach(function (s) {
    var shader = gl.createShader(s[0]);
    gl.shaderSource(shader, s[1]);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    gl.attachShader(program, shader);
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  return program;
}

function createWebGLRenderer() {
  var gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) {
    return null;
  }

  var instanceBuffer, sizeUniform, dprUniform;
  var lost = false;
  // sizes the viewport and uniforms were last set for ("w x h, css w x h")
  var setSize = "";

  function setup() {
    var program = compileProgram(
      gl,
      SEGMENT_VERTEX_SHADER,
      SEGMENT_FRAGMENT_SHADER
    );
    gl.useProgram(program);

    // the 4 corners of a quad, shared by every segment
    var cornerBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    var corner = gl.getAttribLocation(program, "a_corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    // one set of these per segment (instanced)
    instanceBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
    [
      ["a_start", 3, 0],
      ["a_end", 3, 3],
      ["a_cap", 1, 6],
      ["a_color", 4, 7],
      ["a_style", 2, 11],
    ].forEach(function (a) {
      var location = gl.getAttribLocation(program, a[0]);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(
        location,
        a[1],
        gl.FLOAT,
        false,
        SEGMENT_FLOATS * 4,
        a[2] * 4
      );
      gl.vertexAttribDivisor(location, 1);
    });

    sizeUniform = gl.getUniformLocation(program, "u_size");
    dprUniform = gl.getUniformLocation(program, "u_dpr");

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    setSize = "";
  }

  try {
    setup();
  } catch (error) {
    console.warn("WebGL renderer failed, using the 2D canvas.", error);
    replaceCanvas();
    return null;
  }

  // the GPU can drop the context (driver update, sleep); rebuild when it returns
  canvas.addEventListener("webglcontextlost", function (event) {
    event.preventDefault();
    lost = true;
  });
  canvas.addEventListener("webglcontextrestored", function () {
    setup();
    lost = false;
  });

  return {
    kind: "webgl",
    draw: function (list) {
      if (lost) {
        return;
      }
      // each WebGL call costs a few microseconds, so these only run on resize
      var size = canvas.width + "x" + canvas.height + "," + width + "x" + height;
      if (size !== setSize) {
        setSize = size;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(sizeUniform, width, height);
        gl.uniform1f(dprUniform, canvas.width / width);
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!list.count) {
        return;
      }
      // instanceBuffer stays bound to ARRAY_BUFFER after setup()
      gl.bufferData(
        gl.ARRAY_BUFFER,
        list.data.subarray(0, list.count * SEGMENT_FLOATS),
        gl.DYNAMIC_DRAW
      );
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.count);
    },
  };
}

// a canvas that already has a WebGL context can't give a 2D one
function replaceCanvas() {
  var fresh = canvas.cloneNode(false);
  canvas.parentNode.replaceChild(fresh, canvas);
  canvas = fresh;
}

// 2D CANVAS FALLBACK

// adds one segment to the current path, as a filled outline
function traceSegment(ctx, d, i) {
  var x0 = d[i],
    y0 = d[i + 1],
    r0 = d[i + 2],
    x1 = d[i + 3],
    y1 = d[i + 4],
    r1 = d[i + 5];
  var dx = x1 - x0,
    dy = y1 - y0;
  var len = Math.sqrt(dx * dx + dy * dy);
  var ux = len > 0.0001 ? dx / len : 1,
    uy = len > 0.0001 ? dy / len : 0;

  if (d[i + 6] === CAP_RING) {
    // the outer circle one way, the inner one the other way: a hole
    var outer = r0 + r1,
      inner = Math.max(r0 - r1, 0);
    ctx.moveTo(x0 + outer, y0);
    ctx.arc(x0, y0, outer, 0, Math.PI * 2, false);
    ctx.moveTo(x0 + inner, y0);
    ctx.arc(x0, y0, inner, 0, Math.PI * 2, true);
    ctx.closePath();
  } else if (d[i + 6] === CAP_ROUND) {
    // half circle around each end, joined by straight sides
    var a = Math.atan2(-uy, -ux);
    var a1 = a + Math.PI * 0.5;
    var a2 = a - Math.PI * 0.5;
    ctx.moveTo(x0 + r0 * Math.cos(a1), y0 + r0 * Math.sin(a1));
    ctx.arc(x0, y0, r0, a1, a2, true);
    ctx.lineTo(x1 + r1 * Math.cos(a2), y1 + r1 * Math.sin(a2));
    ctx.arc(x1, y1, r1, a2, a1, true);
    ctx.closePath();
  } else {
    var ext = d[i + 6] === CAP_SQUARE ? r0 : 0;
    var sx = x0 - ux * ext,
      sy = y0 - uy * ext,
      ex = x1 + ux * ext,
      ey = y1 + uy * ext;
    var nx = -uy * r0,
      ny = ux * r0;
    ctx.moveTo(sx + nx, sy + ny);
    ctx.lineTo(ex + nx, ey + ny);
    ctx.lineTo(ex - nx, ey - ny);
    ctx.lineTo(sx - nx, sy - ny);
    ctx.closePath();
  }
}

function create2DRenderer() {
  var ctx = canvas.getContext("2d");

  return {
    kind: "2d",
    draw: function (list) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);

      // segments in a row with the same color share one path and one fill
      var d = list.data;
      var open = false;
      var r = -1,
        g = -1,
        b = -1,
        a = -1;
      for (var n = 0; n < list.count; n++) {
        var i = n * SEGMENT_FLOATS;
        var alpha = (d[i + 10] * (1 + d[i + 12])) / 2 / (1 + 2 * d[i + 11]);
        if (d[i + 7] !== r || d[i + 8] !== g || d[i + 9] !== b || alpha !== a) {
          if (open) {
            ctx.fill();
          }
          r = d[i + 7];
          g = d[i + 8];
          b = d[i + 9];
          // no soft edges or fading here: the alpha they would average to
          a = alpha;
          ctx.fillStyle =
            "rgba(" +
            Math.round(r * 255) +
            "," +
            Math.round(g * 255) +
            "," +
            Math.round(b * 255) +
            "," +
            a +
            ")";
          ctx.beginPath();
          open = true;
        }
        traceSegment(ctx, d, i);
      }
      if (open) {
        ctx.fill();
      }
    },
  };
}

var renderer = createWebGLRenderer() || create2DRenderer();
