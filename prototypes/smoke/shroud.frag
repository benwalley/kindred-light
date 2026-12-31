// Mockup UI-025 (GLM-11, DEC-0136, DEC-0142, DEC-0143): the Gloom's smoke round a planet it
// holds, wrapped round it. Rev 3. The owner, of rev 1's Shroud: "darker more like it's sucking in
// all darkness… the inside should be mostly dark with some texture and the outside should have
// slight tendrils that are not as detailed as the inside reaching out"; of rev 2's drawn tendrils:
// "I don't want tendrils like that. The noise was fine. Just not ideal".
//
// Two parts. Inside (the face): nearly black, its texture flowing slowly inward and turning, as if
// the planet drains the dark into itself (two layers of the same domain-warped noise zooming in,
// crossfaded, so it never runs out). Outside: smoke made of noise, as rev 1, but coarser than the
// inside (three octaves), stretched outward from the planet into dark wisps that drift slowly in,
// thinning and breaking up as they reach out, a faint violet at their thin edges. A black edge
// joins the two.
//
// Edge (uStyle): 0 Shroud (rev 1's billowy edge), 1 Wisps (longer, stretched out), 2 Curl (more
// twisted). Light in the dark: dusky tops on the inside's texture, faint embers, the planet's last
// light caught at its rim, violet at the wisps' edges.
//
// `uCover` is how much of the Gloom is left on it: the wisps draw in, holes open in the inside and
// it is gone at 0. Output is premultiplied (normal blend): it darkens what is under it, and its
// light adds on top.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform float uCover;  // 1 full, 0 gone
uniform float uTime;   // seconds
uniform float uSeed;   // each planet's own pattern
uniform float uStyle;  // 0 shroud, 1 wisps, 2 curl
uniform float uDark;   // how black at its thickest, 0 to 1
uniform float uReach;  // the quad reaches this many planet radii from the middle
uniform float uThick;  // how far the smoke reaches past the edge, in planet radii
uniform float uVeil;   // how dark the face is, 0 to 1
uniform float uDetail; // 3 to 7: octaves of the inside's noise
uniform float uFold;   // violet at the wisps' thin edges
uniform float uEmber;  // embers glinting in it
uniform float uRim;    // the planet's light caught at its rim
uniform float uFlow;   // how fast it moves
uniform float uPull;   // how fast the inside drains inward
uniform float uCount;  // how many wisps round the planet, times the look's own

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
/** Coarser noise for the outside: three octaves. */
float fbm3(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int k = 0; k < 3; k++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(1.7, 9.2); a *= 0.5; }
  return v / 0.875;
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

  // Outside: noise stretched outward from the planet. Sampled along each ray from the middle, so
  // features run out from the planet (long along a ray, narrow across it), drifting slowly in.
  float T = uThick * (0.4 + 0.6 * cover);
  float x = max(0.0, d - 1.0);
  float around, outward, curlK;
  if (uStyle < 0.5) {
    around = 3.2; outward = 2.4; curlK = 1.1;    // Shroud
  } else if (uStyle < 1.5) {
    around = 5.0; outward = 0.9; curlK = 0.55;   // Wisps
  } else {
    around = 3.6; outward = 1.6; curlK = 2.2;    // Curl
  }
  vec2 dir = p / max(d, 0.001);
  vec2 u = dir * (around * uCount + x * outward + t * 0.05 * uPull) + s;
  u += curlK * (vec2(fbm3(u * 0.7 + vec2(0.0, t * 0.04)), fbm3(u * 0.7 + vec2(5.2, -t * 0.04))) - 0.5);
  float fo = fbm3(u);
  // Thinner and broken further out, gone past its reach.
  float far = clamp(x / max(0.05, T), 0.0, 1.5);
  float lo = mix(0.32, 0.64, clamp(far, 0.0, 1.0));
  float wisp = smoothstep(lo, lo + 0.2, fo) * (1.0 - smoothstep(0.55, 1.3, far));
  float fringe = (smoothstep(lo - 0.1, lo, fo) - smoothstep(lo, lo + 0.12, fo)) * (1.0 - smoothstep(0.3, 1.2, far));
  // The black edge joining the inside to the wisps.
  float edge = 1.0 - smoothstep(0.05, 0.15 + 0.12 * T, x - 0.06 * (fo - 0.5));

  // Density: the face dark with texture, nearly black at the edge, then the wisps.
  float face = mix(uVeil * (0.9 + 0.2 * (n - 0.5)), 1.0, pow(smoothstep(0.65, 1.0, d), 1.5));
  float dens = d < 1.0 ? face : max(edge, wisp);
  // Thinning: the face's holes open and widen as the Gloom goes; the wisps draw in (T above).
  dens *= clamp(cover * 1.7 - (1.0 - n) * (1.0 - cover) * 1.6, 0.0, 1.0);
  dens = clamp(dens, 0.0, 1.0);
  float a = dens * uDark;

  // Colour: near black; the inside's texture catches a dusky violet light on its tops.
  float tops = smoothstep(0.5, 0.82, n + 0.3 * (nn.y - 0.5)) * (1.0 - smoothstep(0.85, 1.05, d));
  vec3 ink = mix(vec3(0.003, 0.002, 0.007), vec3(0.16, 0.105, 0.26), tops * 0.8);
  vec3 col = ink * a;
  // A faint violet at the wisps' thin edges.
  col += vec3(0.42, 0.24, 1.0) * fringe * step(1.0, d) * uFold * 0.2 * cover;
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
