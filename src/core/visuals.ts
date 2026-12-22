/** Animazioni pronte che seguono la musica: ognuna è una pagina HTML con un disegno fatto dalla scheda grafica. */

type Rgb = [number, number, number];
export const COLORS: Record<string, { name: string; rgb: [Rgb, Rgb, Rgb] }> = {
  oro: { name: "Oro", rgb: [[0.55, 0.22, 0.03], [1, 0.62, 0.16], [1, 0.88, 0.6]] },
  rosso: { name: "Rosso", rgb: [[0.45, 0, 0.05], [1, 0.08, 0.1], [1, 0.5, 0.25]] },
  viola: { name: "Viola e rosa", rgb: [[0.25, 0.03, 0.6], [0.75, 0.1, 0.9], [1, 0.35, 0.6]] },
  blu: { name: "Blu", rgb: [[0.02, 0.08, 0.5], [0.05, 0.4, 1], [0.4, 0.9, 1]] },
  verde: { name: "Verde", rgb: [[0, 0.25, 0.15], [0.1, 0.8, 0.4], [0.75, 1, 0.45]] },
  bianco: { name: "Bianco", rgb: [[0.3, 0.32, 0.36], [0.75, 0.78, 0.82], [1, 1, 1]] },
  festa: { name: "Tutti i colori", rgb: [[1, 0.1, 0.35], [0.1, 0.55, 1], [1, 0.75, 0.1]] },
};
export const DEFAULT_COLORS = "oro";

/** Ogni disegno è una funzione `scene`: `p` va da -1 a 1 in altezza, ed è largo quanto serve. */
export const VISUALS: { id: string; name: string; scene: string }[] = [
  {
    id: "onde",
    name: "Onde",
    scene: `vec3 scene(vec2 p) {
      vec3 col = vec3(0.);
      for (int i = 0; i < 6; i++) {
        float f = float(i);
        float y = sin(p.x * (.5 + f * .15) + b * .4 * (1. + f * .12) + f * 1.7) * (.3 + .3 * mid + .04 * f);
        y += sin(p.x * 1.6 - b * .25 + f * 2.1) * (.08 + .22 * bass);
        float glow = (.014 + .03 * bass) / (abs(p.y - y) + .012);
        col += pal(f * .15 + p.x * .04 + b * .02) * min(glow, 1.6) * .8;
      }
      return col;
    }`,
  },
  {
    id: "barre",
    name: "Barre",
    scene: `vec3 scene(vec2 p) {
      float w = .2;
      float i = floor(p.x / w);
      float f = abs(fract(p.x / w) - .5);
      float far = abs(i + .5) * w / (r.x / r.y);
      float level = far < .4 ? mix(bass, mid, far / .4) : mix(mid, high, (far - .4) / .6);
      float h = .07 + .98 * level * (.4 + .6 * noise(vec2(i * 1.7, b * 1.3)));
      float bar = smoothstep(.42, .34, f) * smoothstep(h + .02, h, abs(p.y));
      float led = smoothstep(.0, .12, abs(fract(abs(p.y) * 7.) - .5) * -1. + .47);
      vec3 col = pal(abs(p.y) * .3 + far * .35 + b * .015) * bar * led * 1.15;
      return col + pal(far * .35) * .1 * exp(-abs(p.y) * 3.) * (.4 + bass);
    }`,
  },
  {
    id: "cerchi",
    name: "Cerchi",
    scene: `vec3 scene(vec2 p) {
      float q = length(p);
      vec3 col = vec3(0.);
      for (int i = 0; i < 8; i++) {
        float age = fract(b) + float(i);
        float edge = abs(q - age * 1.05);
        float ring = smoothstep(.2, .0, edge) * .8 + exp(-edge * 5.) * .3;
        col += pal((floor(b) - float(i)) * .17) * ring * exp(-age * .22) * (.75 + .5 * bass);
      }
      return col + c2 * (.1 + .4 * bass) / (q * 3. + .5);
    }`,
  },
  {
    id: "tunnel",
    name: "Tunnel",
    scene: `vec3 scene(vec2 p) {
      p.x *= .55;
      float q = length(p);
      float a = atan(p.y, p.x) / 6.2832;
      float z = .55 / (q + .06) + d * .8;
      vec2 g = vec2(z * 2.2, (a + z * .03) * 18.);
      vec2 cell = floor(g);
      cell.y = mod(cell.y, 18.);
      vec2 e = abs(fract(g) - .5);
      float tile = smoothstep(.46, .38, max(e.x, e.y));
      float on = smoothstep(.62 - .35 * bass, .85, hash(cell + 3.)) + .12;
      return pal(cell.x * .045 + hash(cell) * .2) * tile * on * (.7 + .6 * bass) * smoothstep(.06, .7, q) * 1.5;
    }`,
  },
  {
    id: "luci",
    name: "Luci",
    scene: `vec3 scene(vec2 p) {
      vec3 col = pal(p.x * .05 + b * .01) * (.05 + .08 * bass);
      for (int l = 0; l < 4; l++) {
        float f = float(l);
        vec2 g = p * (.9 + f * .55) + vec2(b * .035 * (f + 1.) + f * 7.3, d * .06 + f * 3.1);
        vec2 cell = floor(g);
        vec2 at = fract(g) - .5 - (vec2(hash(cell + f), hash(cell + f + 9.)) - .5) * .45;
        float size = (.09 + .16 * hash(cell + 4.)) * (.8 + .5 * bass);
        float dist = length(at);
        float disc = smoothstep(size, size * .72, dist) * (.45 + .55 * smoothstep(size * .4, size, dist));
        float shine = .3 + .7 * noise(vec2(hash(cell) * 40., b * .5)) + high * step(.6, hash(cell + 2.));
        col += pal(hash(cell + 1.) + b * .01) * (disc * .62 + exp(-dist * 9.) * .25) * shine;
      }
      return col;
    }`,
  },
  {
    id: "fumo",
    name: "Fumo",
    scene: `vec3 scene(vec2 p) {
      vec2 q = p * .8;
      vec2 w = vec2(fbm(q + b * .035), fbm(q + 5.2 - b * .03));
      float n = fbm(q + 2.4 * w + vec2(d * .1, 0.));
      vec3 col = mix(c0 * .25, c1, smoothstep(.3, .75, n));
      col += c2 * pow(smoothstep(.45, .9, w.x + .25 * bass), 2.) * (.25 + bass);
      return col * smoothstep(.15, .6, n) * (.65 + .6 * bass);
    }`,
  },
];

const SHADER = `precision highp float;
uniform vec2 r; uniform float b, d, bass, mid, high; uniform vec3 c0, c1, c2;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return v; }
vec3 pal(float x) { x = fract(x) * 3.; vec3 c = x < 1. ? mix(c0, c1, x) : x < 2. ? mix(c1, c2, x - 1.) : mix(c2, c0, x - 2.); return c; }
`;

/** Il programma della pagina. Resta fuori dalla compilazione: gira da solo dentro il riquadro. */
const PROGRAM = `
const canvas = document.querySelector("canvas");
let gl, at, tempo = { bpm: 120, beatAt: 0 }, music = { bass: 0, mid: 0, high: 0, energy: 0 };
let colors = COLORS, preview = false, scale = 1, beat = null, drive = 0, last = 0, slow = 0;
const mod = (x, n) => ((x % n) + n) % n;
function setup() {
  gl = canvas.getContext("webgl", { alpha: false, antialias: false });
  if (!gl) return;
  const program = gl.createProgram();
  for (const [type, id] of [[gl.VERTEX_SHADER, "v"], [gl.FRAGMENT_SHADER, "f"]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, document.getElementById(id).textContent);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  at = Object.fromEntries(["r", "b", "d", "bass", "mid", "high", "c0", "c1", "c2"].map((n) => [n, gl.getUniformLocation(program, n)]));
}
function draw() {
  if (!gl) return;
  const width = Math.max(2, Math.round(innerWidth * scale * (preview ? .4 : 1)));
  const height = Math.max(2, Math.round(innerHeight * scale * (preview ? .4 : 1)));
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); }
  gl.uniform2f(at.r, width, height);
  gl.uniform1f(at.b, beat ?? 0);
  gl.uniform1f(at.d, drive);
  for (const n of ["bass", "mid", "high"]) gl.uniform1f(at[n], music[n]);
  colors.forEach((c, i) => gl.uniform3f(at["c" + i], ...c));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function frame(now) {
  requestAnimationFrame(frame);
  if (preview && now - last < 45) return;
  const gap = (now - last) / 1000, dt = Math.min(.1, gap);
  last = now;
  // Se il PC non ce la fa si disegna più in piccolo, invece di scattare.
  slow = slow * .95 + gap * .05;
  if (!preview && slow > .03 && slow < .5 && scale > .3) { scale *= .75; slow = 0; }
  const target = ((Date.now() - tempo.beatAt) * tempo.bpm) / 60000;
  if (beat === null) beat = mod(target, 1024);
  // Il tempo misurato si ritocca di continuo: ci si avvicina piano, senza salti.
  let error = mod(target - beat, 1);
  if (error > .5) error -= 1;
  beat = mod(beat + (dt * tempo.bpm) / 60 + error * Math.min(1, dt * 2), 1024);
  drive = mod(drive + dt * (.15 + .5 * music.energy + 1.6 * music.bass), 1024);
  draw();
}
addEventListener("message", ({ data, source }) => {
  if (data?.type === "regia:tempo") tempo = data;
  else if (data?.type === "regia:music") music = data;
  else if (data?.type === "regia:visual") { colors = data.colors; preview = data.preview; }
  else if (data?.type === "regia:thumb") { draw(); source.postMessage({ type: "regia:thumb", image: canvas.toDataURL("image/webp", .8) }, "*"); }
});
canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
canvas.addEventListener("webglcontextrestored", setup);
setup();
requestAnimationFrame(frame);
`;

export const colorsOf = (id: string | undefined) => (COLORS[id ?? ""] ?? COLORS[DEFAULT_COLORS]).rgb;

export function visualPage(id: string): string | null {
  const visual = VISUALS.find((v) => v.id === id);
  if (!visual) return null;
  const main = "void main() { gl_FragColor = vec4(min(scene((gl_FragCoord.xy * 2. - r) / r.y), 1.), 1.); }";
  return `<!DOCTYPE html><meta charset="utf-8"><title>${visual.name}</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{display:block;width:100%;height:100%}</style>
<canvas></canvas>
<script id="v" type="x-shader">attribute vec2 p; void main() { gl_Position = vec4(p, 0, 1); }</script>
<script id="f" type="x-shader">${SHADER}${visual.scene}\n${main}</script>
<script>${PROGRAM.replace("COLORS", JSON.stringify(colorsOf(DEFAULT_COLORS)))}</script>`;
}
