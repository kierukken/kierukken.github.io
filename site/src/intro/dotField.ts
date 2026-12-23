import { createRng } from '../core/rng.ts';
import { alphaBar, stepAt } from './denoise.ts';
import { RESOLVE_MS, type Dots } from './opening.ts';
import { DOT_MIN, DOT_RADIUS, DOT_SCALE } from './portraitDots.ts';
import type { Grid } from './source.ts';
import { OPENING } from './timing.ts';

const MAX_LETTERS = 24;

const VERT = `
attribute vec2 a_pos;
attribute vec4 a_dot; // target, noise, letter (-1: portrait), seed
uniform vec2 u_res;
uniform float u_gap, u_dpr, u_abar, u_step;
uniform float u_gone[${MAX_LETTERS}];
varying float v_alpha;
varying float v_radius;
varying float v_size;
void main() {
  // Fresh-looking noise every step, same dot underneath
  float n = a_dot.y * (0.6 + 0.8 * fract(a_dot.w * 97.0 + u_step * 0.618));
  float v = clamp(sqrt(u_abar) * a_dot.x + sqrt(1.0 - u_abar) * n, 0.0, 1.0);
  if (a_dot.z >= 0.0) v *= 1.0 - u_gone[int(a_dot.z)];
  float size = u_gap * ${DOT_SCALE.toFixed(2)} * sqrt(v);
  gl_Position = size < ${DOT_MIN.toFixed(2)} ? vec4(2.0, 2.0, 0.0, 1.0)
    : vec4(a_pos.x / u_res.x * 2.0 - 1.0, 1.0 - a_pos.y / u_res.y * 2.0, 0.0, 1.0);
  // In screen pixels, with room for a soft edge. A dot under two pixels wide can miss every pixel
  // centre: draw it bigger and fainter instead.
  float radius = size * u_dpr * ${DOT_RADIUS.toFixed(2)};
  v_radius = max(radius, 1.0);
  v_alpha = (radius / v_radius) * (radius / v_radius);
  v_size = 2.0 * v_radius + 2.0;
  gl_PointSize = v_size;
}`;

const FRAG = `
precision mediump float;
uniform vec3 u_ink;
varying float v_alpha;
varying float v_radius;
varying float v_size;
void main() {
  float d = length(gl_PointCoord - 0.5) * v_size;
  // How much of this pixel the dot covers, as the still portrait's canvas draws it. The soft edge
  // adds pi/12 to a dot's area; the 0.0833 takes it off again.
  float a = v_alpha * clamp(sqrt(v_radius * v_radius - 0.0833) - d + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(u_ink * a, a);
}`;

function program(gl: WebGLRenderingContext): WebGLProgram | null {
  const p = gl.createProgram();
  if (!p) return null;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}

/** Full-window dots that denoise into `targets`. Null when WebGL can't run them. */
export function createDotField(d: {
  width: number;
  height: number;
  grid: Grid;
  targets: Float32Array;
  letters: Float32Array;
  seed: number;
  onLost: () => void;
}): Dots | null {
  const canvas = document.createElement('canvas');
  canvas.className = 'intro-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(d.width * dpr);
  canvas.height = Math.round(d.height * dpr);
  // Sized in px: the picture is laid out on exactly this window size.
  canvas.style.width = `${d.width}px`;
  canvas.style.height = `${d.height}px`;
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
  if (!gl) return null;
  const prog = program(gl);
  if (!prog) return null;

  const { cols, rows, gap } = d.grid;
  const rng = createRng(d.seed);
  const data = new Float32Array(cols * rows * 6);
  for (let i = 0; i < cols * rows; i++) {
    data.set(
      [((i % cols) + 0.5) * gap, (Math.floor(i / cols) + 0.5) * gap, d.targets[i], rng() ** 2 * 0.8, d.letters[i], rng()],
      i * 6,
    );
  }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const attr = (name: string, size: number, offset: number) => {
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 24, offset * 4);
  };
  attr('a_pos', 2, 0);
  attr('a_dot', 4, 2);
  const u = (name: string) => gl.getUniformLocation(prog, name);
  gl.uniform2f(u('u_res'), d.width, d.height);
  gl.uniform1f(u('u_gap'), gap);
  gl.uniform1f(u('u_dpr'), dpr);
  gl.uniform3f(u('u_ink'), 233 / 255, 231 / 255, 226 / 255);
  const uAbar = u('u_abar');
  const uStep = u('u_step');
  const uGone = u('u_gone[0]');
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const label = document.createElement('div');
  label.className = 'intro-step';
  label.setAttribute('aria-hidden', 'true');
  const hint = document.createElement('div');
  hint.className = 'intro-hint';
  hint.setAttribute('aria-hidden', 'true'); // the page's text is already there for screen readers
  hint.textContent = matchMedia('(pointer: coarse)').matches || d.width < 820 ? 'Tap to skip' : 'Press any key to skip';
  document.body.append(canvas, label, hint);
  let alive = true;
  canvas.addEventListener('webglcontextlost', () => alive && d.onLost());

  const resolvedAt: number[] = new Array(MAX_LETTERS).fill(Infinity);
  const gone = new Float32Array(MAX_LETTERS);
  return {
    draw(ms) {
      const step = stepAt(ms);
      resolvedAt.forEach((t, i) => (gone[i] = Math.max(0, Math.min(1, (ms - t) / RESOLVE_MS))));
      gl.uniform1f(uAbar, alphaBar(step));
      gl.uniform1f(uStep, step);
      gl.uniform1fv(uGone, gone);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, cols * rows);
      label.textContent = `step ${step}/${OPENING.steps}`;
    },
    resolveLetter(i, ms) {
      if (i < MAX_LETTERS) resolvedAt[i] = ms;
    },
    destroy() {
      alive = false;
      canvas.remove();
      label.remove();
      hint.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
