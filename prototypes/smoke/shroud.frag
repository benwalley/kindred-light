// Mockup UI-025 (GLM-11, DEC-0136, DEC-0142): the Gloom's smoke round a planet it holds, a shell
// wrapped round it. Rev 2, the owner of rev 1's Shroud: "darker more like it's sucking in all
// darkness… the edge just looks like a faded out noise rather than tendrils of dark evil… the
// inside should be mostly dark with some texture and the outside should have slight tendrils that
// are not as detailed as the inside reaching out and being interesting."
//
// Two parts. Inside (the face and a band past its edge): nearly black, its texture flowing slowly
// inward and turning, as if the planet drains the dark into itself (two layers of the same
// domain-warped noise zooming in, crossfaded, so it never runs out). Outside: smooth dark tendrils,
// fewer octaves than the inside, growing out of the black edge, thick at the root and thin at the
// tip, each reaching its own length and slowly writhing, with a faint violet glow along their sides.
//
// Tendrils (uStyle): 0 Writhe (curling), 1 Reach (long, straighter fingers), 2 Claw (fewer,
// thicker, hooked). Light in the dark: dusky tops on the inside's texture, faint embers, the
// planet's last light caught at its rim, violet at the tendrils' sides.
//
// `uCover` is how much of the Gloom is left on it: tendrils draw in, holes open in the inside and
// it is gone at 0. Output is premultiplied (normal blend): it darkens what is under it, and its
// light adds on top.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform float uCover;  // 1 full, 0 gone
uniform float uTime;   // seconds
uniform float uSeed;   // each planet's own pattern
uniform float uStyle;  // 0 writhe, 1 reach, 2 claw
uniform float uDark;   // how black at its thickest, 0 to 1
uniform float uReach;  // the quad reaches this many planet radii from the middle
uniform float uThick;  // how far the tendrils reach past the edge, in planet radii
uniform float uVeil;   // how dark the face is, 0 to 1
uniform float uDetail; // 3 to 7: octaves of the inside's noise
uniform float uFold;   // violet along the tendrils
uniform float uEmber;  // embers glinting in it
uniform float uRim;    // the planet's light caught at its rim
uniform float uFlow;   // how fast it moves
uniform float uPull;   // how fast the inside drains inward
uniform float uCount;  // how many tendrils, times the look's own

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

  // Outside: tendrils, each drawn on its own: rooted in the black edge, thick at the root and
  // tapering to a point, its length breathing slowly, bending as it goes out and writhing.
  float T = uThick * (0.4 + 0.6 * cover);
  float x = max(0.0, d - 1.0);
  float N, curl, wr, w0, len;
  if (uStyle < 0.5) {
    N = 9.0; curl = 0.8; wr = 1.0; w0 = 0.09; len = 1.0;     // Writhe
  } else if (uStyle < 1.5) {
    N = 14.0; curl = 0.15; wr = 0.4; w0 = 0.06; len = 1.4;   // Reach
  } else {
    N = 5.0; curl = 1.2; wr = 0.5; w0 = 0.14; len = 1.0;     // Claw
  }
  N = max(2.0, floor(N * uCount + 0.5));
  float tendril = 0.0;
  float sideGlow = 0.0;
  for (int i = 0; i < 36; i++) {
    float fi = float(i);
    if (fi >= N) break;
    float hi = hash(vec2(fi, uSeed));
    float Li = T * len * (0.45 + 0.9 * hash(vec2(fi, uSeed + 1.0))) * (0.8 + 0.25 * sin(t * (0.15 + 0.2 * hi) + fi * 2.0));
    float k = x / max(0.02, Li);
    if (k >= 1.0) continue;
    float base = (fi + 0.5 + (hi - 0.5) * 0.6) / N * TAU + t * 0.01;
    float dirn = hash(vec2(fi, uSeed + 2.0)) < 0.5 ? -1.0 : 1.0;
    float bend = dirn * curl * x * x / max(0.1, Li)
      + wr * 0.3 * x * sin(t * (0.2 + 0.25 * hi) + fi * 3.0)
      + (noise(vec2(x * 2.5 - t * 0.25, fi * 7.0 + uSeed)) - 0.5) * 0.3 * x;
    float da = mod(ang - base - bend + 3.14159265, TAU) - 3.14159265;
    float across = abs(da) * d;
    float wid = w0 * pow(1.0 - k, 0.9) + 0.004;
    // Soft at its sides like smoke, and thinning out toward its tip.
    float m = smoothstep(wid * 1.15, wid * 0.15, across) * (1.0 - 0.55 * k * k);
    tendril = max(tendril, m);
    sideGlow = max(sideGlow, smoothstep(wid * 2.4, wid, across) * (1.0 - m) * (1.0 - k));
  }
  // The black edge they grow from.
  float edge = 1.0 - smoothstep(0.06, 0.16 + 0.1 * T, x - 0.05 * (n - 0.5));

  // Density: the face dark with texture, nearly black at the edge, then the tendrils.
  float face = mix(uVeil * (0.9 + 0.2 * (n - 0.5)), 1.0, pow(smoothstep(0.65, 1.0, d), 1.5));
  float dens = d < 1.0 ? face : max(edge, tendril);
  // Thinning: the face's holes open and widen as the Gloom goes; tendrils draw in (T above).
  dens *= clamp(cover * 1.7 - (1.0 - n) * (1.0 - cover) * 1.6, 0.0, 1.0);
  dens = clamp(dens, 0.0, 1.0);
  float a = dens * uDark;

  // Colour: near black; the inside's texture catches a dusky violet light on its tops.
  float tops = smoothstep(0.5, 0.82, n + 0.3 * (nn.y - 0.5)) * (1.0 - smoothstep(0.85, 1.05, d));
  vec3 ink = mix(vec3(0.003, 0.002, 0.007), vec3(0.16, 0.105, 0.26), tops * 0.8);
  vec3 col = ink * a;
  // A faint violet glow along the tendrils' sides.
  col += vec3(0.42, 0.24, 1.0) * sideGlow * step(1.0, d) * uFold * 0.18 * cover;
  // The planet's last light caught at its rim, broken by the dark.
  float rim = exp(-pow((d - 1.0) / 0.022, 2.0)) * (0.2 + 0.9 * smoothstep(0.45, 0.8, n));
  col += vec3(0.55, 0.4, 1.0) * rim * uRim * 0.3 * smoothstep(0.0, 0.3, cover);
  // Embers: a few faint points that glint and fade, drawn inward with the dark.
  vec2 g = p * 4.5 * exp2(ph) + s;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash(id);
  vec2 off = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
  float ember = smoothstep(0.09, 0.0, length(f - off * 0.7)) * step(0.9, h)
    * pow(0.5 + 0.5 * sin(uTime * (0.7 + h * 2.5) + h * 40.0), 3.0) * sin(ph * 3.14159) * smoothstep(0.3, 0.7, dens);
  col += vec3(0.78, 0.62, 1.0) * ember * uEmber * 0.8;
  finalColor = vec4(col, a);
}
