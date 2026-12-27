// VIS-04: mockup UI-015 rev 5, the sky. Great nebula complexes, each many screens across,
// cover about half the sky, with faint detailed gas everywhere between, as in real Hubble and
// Webb pictures: gas carved by hot stars inside, bright fronts on the sides that face them,
// dark dense dust in silhouette with lit edges, fine filaments at every scale, and colour layered
// by distance from the stars (cool blue-green near them, the main colour further out). Colour
// drifts slowly from area to area. It sits far back, so it moves and zooms little (main.ts:
// depthScale); a faint veil sits a little nearer.
// Value noise whose lattice repeats every 289 cells (the game wraps offsets there, DEC-0079).
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform vec2 uSize;     // the screen, CSS px
uniform vec4 uR;        // the river: noise point at the screen's middle (xy), screen px per unit (z)
uniform vec4 uV;        // the near veil: the same, and how much it shows (w)
uniform float uMode;    // unused since rev 5 (rev 4: 0 River, 1 Veil)
uniform float uStrength;
uniform float uSharp;   // 0 soft to 1 crisp
uniform float uWidth;   // how much of the sky the complexes cover
uniform float uDust;    // dark dust, 0 to 1.5
uniform float uRims;    // bright edges where gas faces the light, 0 to 2
uniform float uHaze;    // faint glow over the whole sky
uniform float uArea;    // how far the colour drifts from area to area, 0 to 1
uniform float uHue;
uniform float uSat;
uniform vec3 uSpace;
uniform vec3 uColorA;   // the gas's main colour
uniform vec3 uColorB;   // its cool outer colour
uniform vec3 uColorC;   // a third, between
uniform vec3 uColorD;   // the hot heart
uniform vec3 uColorE;   // the faint edge

const mat2 M = mat2(2.0, 1.0, -1.0, 2.0);
const float LACUNARITY = 2.2360680;

float hash(vec2 p) {
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p, float octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float total = 0.0;
  for (int i = 0; i < 8; i++) {
    float w = clamp(octaves - float(i), 0.0, 1.0);
    if (w <= 0.0) break;
    sum += amp * w * noise(p);
    total += amp * w;
    p = M * p + vec2(17.0, 31.0);
    amp *= 0.5;
  }
  return sum / max(total, 1e-4);
}

float ridged(vec2 p, float octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float total = 0.0;
  float weight = 1.0;
  for (int i = 0; i < 8; i++) {
    float w = clamp(octaves - float(i), 0.0, 1.0);
    if (w <= 0.0) break;
    float r = 1.0 - abs(2.0 * noise(p) - 1.0);
    r = r * r * weight;
    weight = clamp(r * 1.5, 0.0, 1.0);
    sum += amp * w * r;
    total += amp * w;
    p = M * p + vec2(23.0, 7.0);
    amp *= 0.5;
  }
  return sum / max(total, 1e-4);
}

vec3 turnHue(vec3 c, float a) {
  vec3 k = vec3(0.57735);
  float cs = cos(a);
  return max(vec3(0.0), c * cs + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cs));
}

// The complexes: where a slow, warped field rises above a level (uWidth sets how much of the sky
// they cover). Returns how far inside (0 at the edge) and the direction to their hearts, where
// the hot stars are; the direction is the field's rise, so it never flips.
float complexAt(vec2 p, out vec2 toHeart) {
  vec2 q = vec2(fbm(p * 0.04, 3.0), fbm(p * 0.04 + vec2(5.2, 1.3), 3.0));
  vec2 w = p * 0.08 + 1.2 * q;
  float n = fbm(w, 4.0);
  float e = 0.2;
  vec2 g = vec2(fbm(w + vec2(e, 0.0), 4.0) - n, fbm(w + vec2(0.0, e), 4.0) - n);
  toHeart = g / max(length(g), 1e-5);
  return n - (0.62 - uWidth * 2.0);
}

void main() {
  vec2 px = vUV * uSize - 0.5 * uSize;
  vec2 p = px / uR.z + uR.xy;
  // Detail down to about 1.5 px on screen.
  float oct = clamp(log(uR.z * 2.2 / 1.5) / log(LACUNARITY), 3.0, 8.0);
  float soft = mix(0.45, 0.18, uSharp);

  vec2 L;
  float cn = complexAt(p, L);
  float inside = smoothstep(-0.03, 0.1, cn);
  float heart = smoothstep(0.06, 0.2, cn);
  // Gas folded over itself: a slow warp, then a finer one warped by it.
  vec2 r0 = vec2(fbm(p * 0.3 + vec2(1.0, 7.0), 3.0), fbm(p * 0.3 + vec2(8.0, 3.0), 3.0));
  vec2 r = vec2(fbm(p * 0.6 + 2.0 * r0 + vec2(2.0, 14.0), 4.0), fbm(p * 0.6 + 2.0 * r0 + vec2(11.0, 3.0), 4.0));

  // Glowing gas: thick in the complexes, carved into clouds with dark gaps, crisp at its edges,
  // and hollowed out at the hearts, where the hot stars have blown the gas away (a cavity with
  // bright walls, as in Carina or the Rosette).
  float eps = 0.12;
  float thr = mix(0.68, 0.38, inside) + heart * 0.2;
  float g0 = fbm(p * 0.8 + 1.5 * r, oct);
  float em = smoothstep(thr, thr + soft, g0);
  float gT = fbm((p + L * eps) * 0.8 + 1.5 * r, max(3.0, oct - 2.0));
  float front = pow(clamp((em - smoothstep(thr, thr + soft, gT)) * 3.0, 0.0, 1.0), 1.5) * inside;
  // Fine filaments over all of it, the hair-fine detail of a real nebula.
  float fil = pow(ridged(p * 2.4 + 0.8 * r + vec2(4.0, 9.0), oct), mix(2.5, 6.0, uSharp));
  float grain = fbm(p * 3.0 + 0.8 * r, oct);

  // Dark dust: dense clouds with crisp edges, most at the complexes' rims and between; their
  // edges that face the hot stars glow.
  float dustIn = smoothstep(-0.08, 0.03, cn) * (1.0 - heart * 0.75) * uDust;
  float dn = fbm(p * 0.55 + 1.8 * r + vec2(13.0, 1.0), oct);
  float dust = smoothstep(0.56, 0.56 + soft * 0.5, dn) * dustIn;
  float dT = fbm((p + L * eps * 0.8) * 0.55 + 1.8 * r + vec2(13.0, 1.0), max(3.0, oct - 2.0));
  float dustRim = clamp((dust - smoothstep(0.56, 0.56 + soft * 0.5, dT) * dustIn) * 4.0, 0.0, 1.0);

  // Colour layered by distance from the hot stars: the main colour outside, the third between,
  // the cool colour near the stars, the hot colour on the fronts.
  float hot = heart + (r.x - 0.5) * 0.5;
  vec3 hue = mix(uColorA, uColorC, smoothstep(0.05, 0.5, hot));
  hue = mix(hue, uColorB, smoothstep(0.45, 0.95, hot + (r.y - 0.5) * 0.3));
  vec3 rimColour = mix(uColorD, vec3(1.0), 0.15);

  // Gas is see-through: its glow follows its density smoothly, with strong structure inside, and
  // the crisp detail comes from the filaments, which also trail out past its edges as wisps.
  float body = em * em;
  vec3 light = hue * body * (0.05 + 0.55 * inside) * (0.15 + 1.6 * grain * grain);
  light += hue * fil * (em + (1.0 - em) * 0.25) * (0.1 + 0.9 * inside) * 1.1;
  light += rimColour * front * em * uRims * 0.6;
  // The cavity itself glows faintly with the hot stars' light.
  light += mix(uColorB, vec3(1.0), 0.3) * heart * (0.03 + 0.06 * grain);
  light *= 1.0 - dust * 0.95;
  light += rimColour * dustRim * uRims * (0.25 + 0.75 * inside) * 0.8;
  // Faint gas everywhere between, so the sky is never empty.
  float cirrus = smoothstep(0.42, 0.85, fbm(p * 0.5 + 1.6 * r, oct)) * (0.4 + fil);
  light += mix(uColorC, uColorA, r.y) * cirrus * uHaze * 0.1 * (1.0 - dust);
  light += uColorE * inside * 0.015;

  // How visible stars are here (dust hides the ones behind it), and a cluster in the hearts:
  // alpha 0 to 0.6 is how visible, above 0.6 how thick the cluster (sky.frag).
  float vis = 1.0 - dust * 0.92;
  float crowd = vis * (0.6 + 0.4 * heart);

  // The colour drifts from area to area across the sky.
  if (uArea > 0.0) light = turnHue(light, (fbm(p * 0.012 + vec2(40.0, 9.0), 3.0) - 0.5) * 7.0 * uArea);

  // The near veil: faint wisps a little nearer, which slide over the rest as you fly.
  if (uV.w > 0.0) {
    vec2 v = px / uV.z + uV.xy;
    float vo = clamp(log(uV.z / 1.5) / log(LACUNARITY), 3.0, 7.0);
    vec2 vq = vec2(fbm(v * 0.4, 3.0), fbm(v * 0.4 + vec2(7.0, 2.0), 3.0));
    float f = pow(ridged(v + 1.5 * vq, vo), mix(3.0, 8.0, uSharp));
    float where = smoothstep(0.45, 0.75, fbm(v * 0.15 + vec2(31.0, 5.0), 3.0));
    light += mix(uColorB, uColorA, vq.y) * f * where * uV.w * 1.4;
  }

  float grey = dot(light, vec3(0.299, 0.587, 0.114));
  light = max(vec3(0.0), mix(vec3(grey), turnHue(light, uHue), uSat));
  // A soft shoulder: bright gas rolls off to white but keeps its colour, never a flat blowout.
  light = 1.0 - exp(-light * uStrength * 1.2);
  float dither = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  finalColor = vec4(uSpace + light + dither, clamp(crowd, 0.0, 1.0));
}
