// VIS-01, WLD-13, DEC-0120: the wave of energy as a beacon lights or home is settled (mockup UI-019 rev 7,
// Wisps). No stroked line: one quad round the wave's middle. A soft band out to the light's front,
// its edge broken by domain-warped noise (the noise fed back into its own coordinates, so it rolls
// and curls like smoke) and stretched into strands streaming outward; gold at the outer edge, blue
// smoke trailing behind it. It fades over the light's last `wave.fade` seconds, on a curve that
// stays visible to the end, and is gone exactly as the light reaches its edge.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform float uFront;  // 1 as the wave starts, 0 as it ends
uniform float uTime;   // seconds, for the drift
uniform float uSeed;   // each wave's own pattern
uniform float uTrail;  // how much blue smoke trails behind the edge, 0 to 1
uniform float uFadeA;  // the part of its time it starts to fade at
uniform float uSoft;   // the edge's softness, in fronts (wider when the wave is small on screen)
uniform float uReach;  // the quad reaches this far past the front, in fronts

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
  // Domain warping: the smoke's field, bent by itself, drifting outward and round.
  vec2 q = p * 2.2 + s;
  vec2 w = vec2(fbm(q + vec2(0.0, t * 0.35)), fbm(q + vec2(5.2, -t * 0.3)));
  float n = fbm(q + 2.4 * w + vec2(t * 0.15, -t * 0.1));
  // Wisps: strands along the radius, streaming out.
  float strands = fbm(vec2(ang * 9.0 + 2.0 * w.x, d * 2.2 - t * 1.4) + s);
  float r = 1.0 + (n - 0.5) * 0.18;
  float reach = r + 0.32 * strands * strands;
  float edge = smoothstep(reach + uSoft, r - 0.04, d) * smoothstep(r - 0.22 - uSoft, r - 0.04, d);
  edge *= pow(strands, 1.6) * 2.2;
  float smoke = smoothstep(r, r - 0.8, d) * smoothstep(0.15, 0.9, d) * pow(strands, 2.0) * 1.4;
  vec3 gold = vec3(1.0, 0.74, 0.32);
  vec3 blue = vec3(0.32, 0.66, 1.0);
  vec3 hot = mix(gold, vec3(1.0), 0.45);
  // In fast; from uFadeA of its time it fades, gone exactly at its end.
  float fu = clamp((1.0 - uFront - uFadeA) / max(1e-3, 1.0 - uFadeA), 0.0, 1.0);
  float life = smoothstep(0.0, 0.12, 1.0 - uFront) * (1.0 - fu * fu);
  float e = clamp(edge, 0.0, 1.0) * life;
  float sm = clamp(smoke, 0.0, 1.0) * uTrail * life * 0.95;
  vec3 rgb = mix(gold, hot, smoothstep(0.55, 1.0, e)) * e + blue * sm;
  float a = clamp(e * 0.85 + sm, 0.0, 1.0);
  finalColor = vec4(rgb, a);
}
