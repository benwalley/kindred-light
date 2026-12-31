// Mockup UI-025 (GLM-11, DEC-0136): the Gloom's smoke round a planet it holds. The owner, of
// UI-024's Full smoke: "a little more forboding with more black and more detail and interest and
// more scary beauty", and "more the shape of the planet like it encircles it instead of sitting on
// top of it". So it is a shell: blackest in a band hugging the planet's edge, reaching out past it
// in a ragged edge, a thinner veil over the face so the planet's round shape still reads. It turns
// slowly round the planet, twisted a little more close in. Built from the same domain-warped noise as the wave of
// energy's smoke (fed back into its own coordinates, so it rolls and curls), warped twice for detail.
//
// Looks (uStyle): 0 Shroud, strands curling round the planet; 1 Maelstrom, spiral arms whirling
// round it; 2 Corona, dark flames rising off its edge, a thin violet ring under them like an
// eclipse. Light in it: violet threads where the smoke folds, dusky tops on its billows, faint
// embers that glint and fade, and the planet's own last light caught at its rim.
//
// `uCover` is how much of the Gloom is left on it: the shell thins, holes open in it and it draws
// in toward the planet as its shades go, and it is gone at 0. Output is premultiplied (normal
// blend): it darkens what is under it, and its light adds on top.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform float uCover;  // 1 full, 0 gone
uniform float uTime;   // seconds
uniform float uSeed;   // each planet's own pattern
uniform float uStyle;  // 0 shroud, 1 maelstrom, 2 corona
uniform float uDark;   // how black at its thickest, 0 to 1
uniform float uReach;  // the quad reaches this many planet radii from the middle
uniform float uThick;  // how far past the edge it reaches, in planet radii
uniform float uVeil;   // how much of the face it covers, 0 to 1
uniform float uDetail; // 3 to 7: octaves of noise, and how fine
uniform float uFold;   // violet threads in the folds
uniform float uEmber;  // embers glinting in it
uniform float uRim;    // the planet's light caught at its rim
uniform float uFlow;   // how fast it moves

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
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main() {
  vec2 p = (vUV * 2.0 - 1.0) * uReach;
  float d = length(p);
  float ang = atan(p.y, p.x);
  float t = uTime * uFlow;
  float cover = clamp(uCover, 0.0, 1.0);
  vec2 s = vec2(uSeed * 13.1, uSeed * 7.3);
  float sc = 1.3 + 0.3 * (uDetail - 3.0);
  // It turns round the planet, so it wraps it, twisted a little more close in. The twist is fixed
  // and the whole turns as one, so it never winds up tighter over time.
  bool whirl = uStyle > 0.5 && uStyle < 1.5;
  float spin = whirl ? 0.16 : 0.06;
  float twist = (whirl ? 1.1 : 0.35) / (0.4 + d);
  vec2 q = rot(t * spin + twist) * p * sc + s;
  vec2 w = vec2(fbm(q + vec2(0.0, t * 0.08)), fbm(q + vec2(5.2, -t * 0.07)));
  float n = fbm(q + 2.6 * w + vec2(t * 0.04, -t * 0.03));
  float n2 = fbm(q * 2.2 + 3.0 * w.yx - vec2(t * 0.05));

  // The shell: how far past the edge it reaches, drawn in as it thins.
  float T = uThick * (0.35 + 0.65 * cover);
  float e;
  float bands = 1.0;
  if (uStyle < 0.5) {
    // Shroud: strands curling round the planet.
    float strands = fbm(vec2(ang * 6.0 + w.x * 2.5, (d - 1.0) * 5.0 - t * 0.15) + s);
    e = 0.35 * (n - 0.5) + 0.7 * strands * strands;
  } else if (uStyle < 1.5) {
    // Maelstrom: arms spiralling round it.
    float arms = 0.5 + 0.5 * sin(ang * 3.0 - log(d + 0.05) * 7.0 + t * 0.5 + n * 4.0);
    e = 0.25 * (n - 0.5) + 0.55 * arms;
    bands = 0.55 + 0.6 * smoothstep(0.15, 0.85, arms);
  } else {
    // Corona: dark flames rising off its edge.
    float fl = fbm(vec2(ang * 9.0 + w.x * 1.5, d * 2.4 - t * 0.45) + s);
    e = 0.15 * (n - 0.5) + 1.3 * pow(fl, 2.2);
  }
  float x = (d - 1.0) / max(0.05, T);
  float outer = 1.0 - smoothstep(0.0, max(0.2, 0.55 + e), x);
  float face = mix(uVeil * (0.55 + 0.6 * n2), 1.0, pow(smoothstep(0.55, 1.0, d), 1.5));
  float dens = d < 1.0 ? face * (0.75 + 0.4 * n) : outer * bands * (0.5 + 0.75 * n);
  // Blackest in a band hugging the edge.
  float band = exp(-pow((d - 1.0 - 0.06 - 0.12 * T) / (0.12 + 0.22 * T), 2.0));
  dens = max(dens, band * (0.88 + 0.3 * n) * mix(1.0, bands, 0.5));
  // Thinning: holes open in it and widen as the Gloom goes.
  dens *= clamp(cover * 1.7 - (1.0 - n) * (1.0 - cover) * 1.6, 0.0, 1.0);
  dens = clamp(dens, 0.0, 1.0);
  float a = dens * uDark;

  // Colour: near black, its billows' tops catching a dusky violet light.
  // (Finer detail in them from the second warp, so the billows have texture.)
  float tops = smoothstep(0.52, 0.85, n + 0.35 * w.y) * (0.55 + 0.6 * n2);
  vec3 ink = mix(vec3(0.004, 0.003, 0.009), vec3(0.17, 0.115, 0.27), tops * 0.75);
  vec3 col = ink * a;
  float inside = smoothstep(0.12, 0.5, dens);
  // Thin violet threads where it folds, only out in the shell (on the face they read as veins),
  // brightest where the smoke is neither thin nor thickest, turning magenta deep in.
  float fold = pow(clamp(1.0 - abs(n - w.x) * 2.6, 0.0, 1.0), 7.0);
  float shell = smoothstep(0.9, 1.08, d);
  float mid = smoothstep(0.15, 0.45, dens) * smoothstep(1.05, 0.55, dens);
  col += mix(vec3(0.42, 0.24, 1.0), vec3(0.72, 0.22, 0.8), n2) * fold * shell * mid * uFold * 0.5;
  // The planet's last light caught at its rim, broken by the smoke.
  float rimW = uStyle > 1.5 ? 0.035 : 0.025;
  float rim = exp(-pow((d - 1.0) / rimW, 2.0)) * (0.25 + 0.9 * smoothstep(0.4, 0.8, n2));
  col += vec3(0.55, 0.4, 1.0) * rim * uRim * (uStyle > 1.5 ? 0.9 : 0.22) * smoothstep(0.0, 0.3, cover);
  // Embers: a few faint points that glint and fade, drifting with the smoke.
  vec2 g = q * 5.0;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash(id + s);
  vec2 off = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
  float ember = smoothstep(0.09, 0.0, length(f - off * 0.7)) * step(0.9, h)
    * pow(0.5 + 0.5 * sin(uTime * (0.7 + h * 2.5) + h * 40.0), 3.0);
  col += vec3(0.78, 0.62, 1.0) * ember * inside * uEmber * 0.9;
  finalColor = vec4(col, a);
}
