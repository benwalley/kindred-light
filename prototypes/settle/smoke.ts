/**
 * Mockup UI-019 rev 3's wave of energy (DEC-0120, the owner after rev 2: "Shimmer is closest, but I
 * don't want a hard line. I want it more like smoke… don't just do a ring. I only need the color on
 * the outside… gold and blue mixed"). No stroked lines: each wave is one quad round its middle
 * drawn by a fragment shader. A soft band grows out to the light's front, its edges broken up by
 * domain-warped noise (the noise fed back into its own coordinates, so it rolls and curls like
 * smoke); behind the band, faint uncoloured smoke thins out toward the middle; only the outer edge
 * is coloured, gold and blue mixed by a slower noise. Three styles:
 * - Billow: thick rolling smoke, the edge pushed in and out in puffs.
 * - Wisps: fibrous strands streaming outward past the front, stretched along the radius.
 * - Veil: a thin haze with curtains of light at its edge, like an aurora seen from above.
 * Soft motes of light drift behind the front in each (sprites, in settle.ts).
 *
 * How it scales: one quad per wave on screen (home's and any beacon lit in the last few seconds),
 * gone once the wave has spread; its cost is the pixels it covers for about 3 s.
 */
import { Container, Geometry, Mesh, Shader, UniformGroup } from 'pixi.js';
import vert from '../../src/render/shaders/fullscreen.vert?raw';

export type SmokeId = 'billow' | 'wisps' | 'veil';
export const SMOKE = {
  style: 'wisps' as SmokeId,
  /** 0 all gold, 1 all blue, 0.5 both mixed. */
  blue: 0.5,
  /** How much blue smoke trails behind the gold edge, 0 to 1 (rev 5: full, and blue). */
  trail: 1,
  /** It fades over this many seconds, ending exactly as the light reaches its edge (rev 6). */
  fadeLen: 0.8,
  /** The wave's whole time, s (CONFIG.waveTime), to turn those into parts of it. */
  waveTime: 2.8,
};

/** The part of the wave's time it fades over: its last `fadeLen` s, gone exactly as it ends. */
function fadeSpan(): [number, number] {
  return [Math.max(0, 1 - SMOKE.fadeLen / SMOKE.waveTime), 1];
}

/** How much of the wave shows at `k` of its time, 0 to 1 (the shader's own, for the motes). */
export function lifeAt(k: number): number {
  const [a, b] = fadeSpan();
  const u = Math.min(1, Math.max(0, (k - a) / Math.max(1e-3, b - a)));
  // Stays visible to the last moment (rev 6), the same curve as the shader's.
  return 1 - u * u;
}

const STYLE_ID: Record<SmokeId, number> = { billow: 0, wisps: 1, veil: 2 };
/** The quad reaches this far past the front, in fronts: room for wisps and the soft edge. */
const REACH = 1.45;

const frag = /* glsl */ `
precision highp float;
in vec2 vUV;
out vec4 finalColor;
uniform float uFront;   // 1 as the wave starts, 0 as it ends
uniform float uTime;
uniform float uSeed;
uniform float uStyle;   // 0 billow, 1 wisps, 2 veil
uniform float uBlue;    // 0 gold, 1 blue
uniform float uTrail;
uniform float uFadeA;  // the part of its time it starts to fade at
uniform float uFadeB;  // and is gone at
uniform float uSoft;    // the edge's softness, in fronts (wider when the wave is small on screen)

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int k = 0; k < 5; k++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}

void main() {
  vec2 p = (vUV * 2.0 - 1.0) * ${REACH.toFixed(2)};
  float d = length(p);
  float ang = atan(p.y, p.x);
  float t = uTime;
  vec2 s = vec2(uSeed * 13.1, uSeed * 7.3);
  // Domain warping: the smoke's field, bent by itself, drifting outward and round.
  vec2 q = p * 2.2 + s;
  vec2 w = vec2(fbm(q + vec2(0.0, t * 0.35)), fbm(q + vec2(5.2, -t * 0.3)));
  float n = fbm(q + 2.4 * w + vec2(t * 0.15, -t * 0.1));
  // Wisps: strands along the radius, streaming out.
  float strands = fbm(vec2(ang * 9.0 + 2.0 * w.x, d * 2.2 - t * 1.4) + s);
  // Veil: curtains round the edge, slowly folding.
  float curtain = fbm(vec2(ang * 5.0 + t * 0.25 + 1.5 * w.y, d * 0.8) + s);

  float edge;   // 0 to 1: the coloured outer edge
  float smoke;  // 0 to 1: faint smoke behind it
  if (uStyle < 0.5) {
    float r = 1.0 + (n - 0.5) * 0.35;
    edge = smoothstep(r + uSoft, r - 0.05, d) * smoothstep(r - 0.32 - uSoft, r - 0.06, d);
    edge *= 0.45 + 0.9 * n;
    smoke = smoothstep(r, r - 0.9, d) * smoothstep(0.1, 0.9, d) * (0.3 + 0.8 * w.x);
  } else if (uStyle < 1.5) {
    float r = 1.0 + (n - 0.5) * 0.18;
    float reach = r + 0.32 * strands * strands;
    edge = smoothstep(reach + uSoft, r - 0.04, d) * smoothstep(r - 0.22 - uSoft, r - 0.04, d);
    edge *= pow(strands, 1.6) * 2.2;
    smoke = smoothstep(r, r - 0.8, d) * smoothstep(0.15, 0.9, d) * pow(strands, 2.0) * 1.4;
  } else {
    float r = 1.0 + (curtain - 0.5) * 0.12;
    float hang = 0.12 + 0.35 * curtain;
    edge = smoothstep(r + uSoft * 0.6, r - 0.02, d) * smoothstep(r - hang - uSoft, r - 0.02, d);
    edge *= 0.3 + 1.2 * curtain * curtain;
    smoke = smoothstep(r, r - 0.7, d) * smoothstep(0.2, 0.95, d) * 0.5 * (0.4 + n);
  }
  // Gold and blue, mixed by a slow noise round the edge.
  float m = smoothstep(0.32, 0.68, fbm(vec2(ang * 1.6, d * 1.2 - t * 0.2) + s * 0.5 + 3.0 * w));
  m = mix(m, uBlue, abs(uBlue - 0.5) * 2.0);
  vec3 gold = vec3(1.0, 0.74, 0.32);
  vec3 blue = vec3(0.32, 0.66, 1.0);
  vec3 col = mix(gold, blue, m);
  vec3 hot = mix(col, vec3(1.0), 0.45);
  // In fast, then gone well before the light stops (rev 5: from uFadeA to uFadeB of its time).
  float fu = clamp((1.0 - uFront - uFadeA) / max(1e-3, uFadeB - uFadeA), 0.0, 1.0);
  float life = smoothstep(0.0, 0.12, 1.0 - uFront) * (1.0 - fu * fu);
  float e = clamp(edge, 0.0, 1.0) * life;
  // The trail behind the gold edge is blue (rev 5).
  float sm = clamp(smoke, 0.0, 1.0) * uTrail * life * 0.95;
  vec3 rgb = mix(col, hot, smoothstep(0.55, 1.0, e)) * e + blue * sm;
  float a = clamp(e * 0.85 + sm, 0.0, 1.0);
  finalColor = vec4(rgb, a);
}
`;

interface Quad {
  mesh: Mesh<Geometry, Shader>;
  positions: Float32Array;
  geometry: Geometry;
  uniforms: UniformGroup;
}

export const LAYER = new Container({ label: 'ui019 smoke', blendMode: 'add' });
const quads: Quad[] = [];
let used = 0;
const f1 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });

function makeQuad(): Quad {
  const positions = new Float32Array(8);
  const geometry = new Geometry({
    attributes: { aPosition: positions, aUV: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) },
    indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const uniforms = new UniformGroup({
    uFront: f1(1),
    uTime: f1(0),
    uSeed: f1(0),
    uStyle: f1(0),
    uBlue: f1(0.5),
    uTrail: f1(1),
    uFadeA: f1(0.1),
    uFadeB: f1(0.5),
    uSoft: f1(0.1),
  });
  const shader = Shader.from({ gl: { vertex: vert, fragment: frag }, resources: { smokeUniforms: uniforms } });
  const mesh = new Mesh({ geometry, shader, label: 'smoke wave' });
  LAYER.addChild(mesh);
  return { mesh, positions, geometry, uniforms };
}

export function begin(): void {
  used = 0;
}

/** One wave: its middle and front, screen px; `front` 1 to 0; `seed` keeps its own pattern. */
export function draw(x: number, y: number, r: number, front: number, time: number, seed: number): void {
  const quad = quads[used] ?? makeQuad();
  quads[used++] = quad;
  const h = r * REACH;
  const pos = quad.positions;
  pos[0] = x - h;
  pos[1] = y - h;
  pos[2] = x + h;
  pos[3] = y - h;
  pos[4] = x + h;
  pos[5] = y + h;
  pos[6] = x - h;
  pos[7] = y + h;
  quad.geometry.getBuffer('aPosition').update();
  const u = quad.uniforms.uniforms as Record<string, number>;
  u['uFront'] = front;
  u['uTime'] = time;
  u['uSeed'] = (seed % 97) * 0.37;
  u['uStyle'] = STYLE_ID[SMOKE.style];
  u['uBlue'] = SMOKE.blue;
  u['uTrail'] = SMOKE.trail;
  [u['uFadeA'], u['uFadeB']] = fadeSpan();
  // At least ~18 screen px of softness, so a small wave never shows a line.
  u['uSoft'] = Math.min(0.4, Math.max(0.08, 18 / Math.max(1, r)));
  quad.uniforms.update();
  quad.mesh.visible = true;
}

export function end(): void {
  for (let k = used; k < quads.length; k++) (quads[k] as Quad).mesh.visible = false;
}
