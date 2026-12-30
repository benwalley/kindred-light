// Mockup UI-022 rev 2 (GLM-11, DEC-0136): the shadow over a planet the Gloom holds, as dark smoke.
// Built from the wave of energy's smoke (src/render/shaders/smoke.frag, UI-019 Wisps): the same
// domain-warped noise (fed back into its own coordinates, so it rolls and curls), here dark and
// slow, covering the planet out past its edge, with faint violet glints where it folds. `uCover`
// is how much of the Gloom is left on it: the smoke thins and draws in as its shades go, and is
// gone at 0. Output is premultiplied (normal blend), so it darkens what is under it.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform float uCover;  // 1 full, 0 gone
uniform float uTime;   // seconds
uniform float uSeed;   // each planet's own pattern
uniform float uStyle;  // 0 billow, 1 wisps, 2 veil
uniform float uDark;   // how dark at its thickest, 0 to 1
uniform float uViolet; // the glints, 0 to 1.5
uniform float uReach;  // the quad reaches this many planet radii from the middle

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int k = 0; k < 5; k++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}

void main() {
  vec2 p = (vUV * 2.0 - 1.0) * uReach;
  float d = length(p);
  float ang = atan(p.y, p.x);
  float t = uTime;
  vec2 s = vec2(uSeed * 13.1, uSeed * 7.3);
  vec2 q = p * 1.7 + s;
  vec2 w = vec2(fbm(q + vec2(0.0, t * 0.11)), fbm(q + vec2(5.2, -t * 0.09)));
  float n = fbm(q + 2.3 * w + vec2(t * 0.05, -t * 0.04));
  float cover = clamp(uCover, 0.0, 1.0);
  // The smoke's reach, in planet radii: past the edge when full, drawn in as it thins.
  float R = 0.6 + 0.9 * cover;
  float dens;
  if (uStyle < 0.5) {
    // Billow: thick rolling puffs, the edge pushed in and out.
    float edge = R + (n - 0.5) * 0.6;
    dens = smoothstep(edge, edge - 0.4, d) * (0.6 + 0.7 * n);
  } else if (uStyle < 1.5) {
    // Wisps: strands curling out from the planet, slowly streaming.
    // (Strands only toward the edge: near the middle they would meet in a pinwheel.)
    float strands = fbm(vec2(ang * 7.0 + 2.0 * w.x, d * 2.0 - t * 0.3) + s);
    float outer = smoothstep(0.35, 0.9, d);
    float edge = R + (n - 0.5) * 0.3 + 0.5 * strands * strands * cover;
    dens = smoothstep(edge, edge - 0.35, d) * mix(0.55 + 0.6 * n, 0.45 + 0.9 * strands, outer);
  } else {
    // Veil: a thin haze over all of it, curtains drifting through.
    float curtain = fbm(vec2(ang * 4.0 + w.y * 1.6, d * 0.8 + t * 0.12) + s);
    float edge = R + (n - 0.5) * 0.25;
    dens = smoothstep(edge + 0.15, edge - 0.55, d) * (0.4 + 0.35 * n + 0.9 * pow(curtain, 3.0) * smoothstep(0.3, 0.9, d));
  }
  dens = clamp(dens, 0.0, 1.0);
  float a = dens * uDark * smoothstep(0.0, 0.2, cover);
  // Violet glints where the smoke folds, and a faint sheen at its thin edge.
  float fold = pow(clamp(1.0 - abs(n - w.x) * 1.6, 0.0, 1.0), 4.0) * smoothstep(0.35, 0.7, n);
  float rim = smoothstep(0.05, 0.3, dens) * smoothstep(0.85, 0.35, dens);
  // Its tops catch a dusky light, like the sky's clouds, so it reads as smoke over the planet.
  float tops = smoothstep(0.45, 0.8, n + 0.25 * w.y);
  vec3 ink = mix(vec3(0.012, 0.008, 0.026), vec3(0.15, 0.11, 0.24), tops * 0.7);
  vec3 vio = vec3(0.56, 0.38, 1.0);
  vec3 glint = vio * (fold * 0.4 + rim * 0.2 * n) * uViolet;
  finalColor = vec4((ink + glint) * a, a);
}
