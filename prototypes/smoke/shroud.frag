// Mockup UI-025 (GLM-11, DEC-0136, DEC-0142, DEC-0143): the Gloom's smoke round a planet it
// holds, wrapped round it. Rev 4. The owner, of rev 3: "The 'before' where it looks like it's
// smoking off the edge is the closest. I like the inside of the others. But the outside of
// 'before'".
//
// Two parts. Inside (the face), as revs 2 and 3: nearly black, its texture flowing slowly inward
// and turning, as if the planet drains the dark into itself (two layers of the same domain-warped
// noise zooming in, crossfaded, so it never runs out). Outside, UI-024's smoke ("Before") as it
// was: warped noise with strands streaming out from the planet, as if it smokes off the edge, its
// tops catching a dusky light and violet where it folds. The strands now wrap round the planet
// without a seam. The two meet just inside the planet's edge.
//
// Edge (uStyle): 0 Smoking (Before's edge), 1 Longer (the strands reach further, slower and
// fewer). Light in the dark: dusky tops, faint embers inside, the planet's last light caught at its
// rim, violet where the outside smoke folds.
//
// `uCover` is how much of the Gloom is left on it: the outside smoke draws in, holes open in the
// inside and it is gone at 0. Output is premultiplied (normal blend): it darkens what is under it,
// and its light adds on top.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform float uCover;  // 1 full, 0 gone
uniform float uTime;   // seconds
uniform float uSeed;   // each planet's own pattern
uniform float uStyle;  // 0 smoking, 1 longer
uniform float uDark;   // how black at its thickest, 0 to 1
uniform float uReach;  // the quad reaches this many planet radii from the middle
uniform float uThick;  // how far the smoke reaches past the edge, roughly in planet radii
uniform float uVeil;   // how dark the face is, 0 to 1
uniform float uDetail; // 3 to 7: octaves of the inside's noise
uniform float uFold;   // violet where the outside smoke folds
uniform float uEmber;  // embers glinting in it
uniform float uRim;    // the planet's light caught at its rim
uniform float uFlow;   // how fast it moves
uniform float uPull;   // how fast the inside drains inward
uniform float uLight;  // all the light in the smoke: its tops, violet and rim; 0 is black
uniform float uCount;  // how many strands round the planet, times the look's own

const float TAU = 6.2831853;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5, tot = 0.0;
  for (int k = 0; k < 7; k++) {
    if (float(k) >= uDetail) break;
    v += a * noise(p);
    tot += a;
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v / tot;
}
/** The outside's noise: UI-024's, five octaves. */
float fbm5(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int k = 0; k < 5; k++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
/** Noise that repeats every `P` along x (P whole), so strands wrap round the planet seamlessly. */
float noiseP(vec2 p, float P) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float i0 = mod(i.x, P), i1 = mod(i.x + 1.0, P);
  return mix(mix(hash(vec2(i0, i.y)), hash(vec2(i1, i.y)), u.x),
             mix(hash(vec2(i0, i.y + 1.0)), hash(vec2(i1, i.y + 1.0)), u.x), u.y);
}
float fbmP(vec2 p, float P) {
  float v = 0.0, a = 0.5;
  for (int k = 0; k < 5; k++) { v += a * noiseP(p, P); p = p * 2.0 + vec2(1.7, 9.2); P *= 2.0; a *= 0.5; }
  return v;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

/** The inside's texture at scale `k`: warped noise, turned a little more close in. */
vec2 inner(vec2 p, float k, float t, vec2 s) {
  vec2 q = rot(t * 0.05 + 0.5 / (0.35 + length(p))) * p * k * 1.6 + s;
  vec2 w = vec2(fbm(q + vec2(0.0, t * 0.06)), fbm(q + vec2(5.2, -t * 0.05)));
  return vec2(fbm(q + 2.4 * w), w.x);
}

void main() {
  vec2 p = (vUV * 2.0 - 1.0) * uReach;
  float d = length(p);
  float ang = atan(p.y, p.x);
  float t = uTime * uFlow;
  float cover = clamp(uCover, 0.0, 1.0);
  vec2 s = vec2(uSeed * 13.1, uSeed * 7.3);

  // Inside: draining inward. Two layers zooming in an octave apart, crossfaded, never running out.
  float ph = fract(t * 0.05 * uPull);
  vec2 A = inner(p, exp2(ph), t, s);
  vec2 B = inner(p, exp2(ph - 1.0), t, s + 3.7);
  vec2 nn = mix(A, B, ph);
  float n = nn.x;

  // Inside's density: nearly black, a little texture, black at the edge.
  float face = mix(uVeil * (0.9 + 0.2 * (n - 0.5)), 1.0, pow(smoothstep(0.65, 1.0, d), 1.5));
  // Thinning: holes open and widen as the Gloom goes.
  face *= clamp(cover * 1.7 - (1.0 - n) * (1.0 - cover) * 1.6, 0.0, 1.0);
  float tops = smoothstep(0.5, 0.82, n + 0.3 * (nn.y - 0.5));
  vec3 inkIn = mix(vec3(0.003, 0.002, 0.007), vec3(0.16, 0.105, 0.26), tops * 0.8) * uLight;

  // Outside: UI-024's smoke, streaming off the edge. Only worked out near and past the edge.
  float mixOut = smoothstep(0.9, 1.04, d);
  float densOut = 0.0;
  vec3 colOut = vec3(0.0);
  if (mixOut > 0.0) {
    float lenK, P, rad, speed;
    if (uStyle < 0.5) { lenK = 1.0; P = 44.0; rad = 2.0; speed = 0.3; }   // Smoking
    else { lenK = 1.7; P = 30.0; rad = 1.3; speed = 0.2; }               // Longer
    P = max(4.0, floor(P * uCount + 0.5));
    vec2 q = p * 1.7 + s;
    vec2 w = vec2(fbm5(q + vec2(0.0, t * 0.11)), fbm5(q + vec2(5.2, -t * 0.09)));
    float no = fbm5(q + 2.3 * w + vec2(t * 0.05, -t * 0.04));
    float around = ang / TAU + 0.5;
    float strands = fbmP(vec2(around * P + 2.0 * w.x, d * rad - t * speed) + s, P);
    float R = 0.6 + (0.4 + uThick) * cover;
    float edge = R + (no - 0.5) * 0.3 + 0.5 * lenK * strands * strands * cover;
    densOut = smoothstep(edge, edge - 0.35 * mix(1.0, lenK, 0.5), d) * (0.45 + 0.9 * strands);
    // A thin black band holds the edge, so the inside never shows through at the rim.
    densOut = max(densOut, (1.0 - smoothstep(0.0, 0.05, d - 1.0)) * smoothstep(0.0, 0.2, cover));
    densOut = clamp(densOut, 0.0, 1.0) * smoothstep(0.0, 0.2, cover);
    float topsO = smoothstep(0.45, 0.8, no + 0.25 * w.y);
    vec3 inkO = mix(vec3(0.012, 0.008, 0.026), vec3(0.15, 0.11, 0.24), topsO * 0.7) * uLight;
    float fold = pow(clamp(1.0 - abs(no - w.x) * 1.6, 0.0, 1.0), 4.0) * smoothstep(0.35, 0.7, no);
    float sheen = smoothstep(0.05, 0.3, densOut) * smoothstep(0.85, 0.35, densOut);
    vec3 glint = vec3(0.56, 0.38, 1.0) * (fold * 0.4 + sheen * 0.2 * no) * uFold * uLight;
    colOut = (inkO + glint) * densOut;
  }

  float dens = clamp(mix(face, densOut, mixOut), 0.0, 1.0);
  float a = dens * uDark;
  vec3 col = mix(inkIn * clamp(face, 0.0, 1.0), colOut, mixOut) * uDark;
  // The planet's last light caught at its rim, broken by the dark.
  float rim = exp(-pow((d - 1.0) / 0.022, 2.0)) * (0.2 + 0.9 * smoothstep(0.45, 0.8, n));
  col += vec3(0.55, 0.4, 1.0) * rim * uRim * uLight * 0.3 * smoothstep(0.0, 0.3, cover);
  // Embers: a few faint points that glint and fade, drawn inward with the dark.
  vec2 g = p * 4.5 * exp2(ph) + s;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash(id);
  vec2 off = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
  float ember = smoothstep(0.09, 0.0, length(f - off * 0.7)) * step(0.9, h)
    * pow(0.5 + 0.5 * sin(uTime * (0.7 + h * 2.5) + h * 40.0), 3.0) * sin(ph * 3.14159)
    * smoothstep(0.3, 0.7, face) * (1.0 - mixOut);
  col += vec3(0.78, 0.62, 1.0) * ember * uEmber * 0.8;
  finalColor = vec4(col, a);
}
