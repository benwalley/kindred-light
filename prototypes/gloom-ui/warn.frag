// Turned down in UI-026 rev 3 (the owner chose the Journal turning red); kept for the record, not used.
// Mockup UI-026 rev 2 (GLM-37): the warning when a swarm enters the light round your planet, drawn
// over the whole screen. The owner, of rev 1's banner, edge and ring: "I want to explore other
// ideas. Maybe a pulse or a red fog on the side?"
//
// uStyle: 0 Pulse (a slow heartbeat round the whole screen, stronger on the side Home is on),
// 1 Red fog (red fog drifting in on that side), 2 Dark fog (the Gloom's black smoke creeping in on
// that side, a little violet), 3 Red pulse (a red glow on that side, beating).
//
// uDir is the side, a unit vector in screen space (y down): toward Home when it is off screen,
// toward the swarm when Home is on screen. uAmt fades it in and out and grows as the swarm nears.
// Output is premultiplied (normal blend).
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform float uStyle;
uniform float uTime;
uniform float uAmt;
uniform float uAspect; // width / height
uniform float uDirX;
uniform float uDirY;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int k = 0; k < 5; k++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
/** A heartbeat: two beats, then a rest, every 1.5 s. */
float beat(float t) {
  float m = mod(t, 1.5);
  return exp(-pow(m / 0.11, 2.0)) + 0.6 * exp(-pow((m - 0.3) / 0.11, 2.0));
}

void main() {
  vec2 q = vUV - 0.5;                       // -0.5..0.5 each way
  vec2 dir = normalize(vec2(uDirX, uDirY) + 1e-5);
  // How near the screen's edge (1 at the edge, 0 in the middle), squarish so the corners fill too.
  vec2 e2 = abs(q) * 2.0;
  float edge = max(e2.x, e2.y);
  float rnd = length(q * vec2(uAspect, 1.0)) / length(vec2(0.5 * uAspect, 0.5));
  // Which side: 1 facing uDir, 0 opposite.
  vec2 qn = normalize(q * vec2(uAspect, 1.0) + 1e-5);
  float side = smoothstep(-0.35, 0.9, dot(qn, dir));
  float t = uTime;
  vec3 col = vec3(0.0);
  float a = 0.0;
  if (uStyle < 0.5) {
    // Pulse: a vignette round it all, beating, stronger on Home's side.
    float b = 0.4 + 0.6 * beat(t);
    float v = smoothstep(0.4, 1.05, rnd) * (0.3 + 0.7 * side);
    a = v * b * 0.8;
    col = vec3(0.55, 0.04, 0.24) * a;
  } else if (uStyle < 1.5) {
    // Red fog: noise drifting in from that side, breathing slowly.
    vec2 uv = vec2(q.x * uAspect, q.y) * 3.2;
    vec2 w = vec2(fbm(uv + vec2(0.0, t * 0.08)), fbm(uv + vec2(5.2, -t * 0.07)));
    float n = fbm(uv + 2.0 * w - dir * t * 0.12);
    float reach = 0.42 - 0.06 * sin(t * 0.9);
    float m = smoothstep(reach, reach + 0.45, edge + (n - 0.5) * 1.3) * side;
    a = m * (0.35 + 0.6 * n);
    col = mix(vec3(0.32, 0.02, 0.04), vec3(0.7, 0.1, 0.12), n) * a;
  } else if (uStyle < 2.5) {
    // Dark fog: the Gloom's own smoke creeping in, black with a little violet in its folds.
    vec2 uv = vec2(q.x * uAspect, q.y) * 3.2;
    vec2 w = vec2(fbm(uv + vec2(0.0, t * 0.07)), fbm(uv + vec2(5.2, -t * 0.06)));
    float n = fbm(uv + 2.2 * w - dir * t * 0.1);
    float reach = 0.38 - 0.06 * sin(t * 0.8);
    float x = edge + (n - 0.5) * 0.8;
    float m = smoothstep(reach, reach + 0.35, x) * side;
    a = clamp(m * (0.8 + 0.4 * n), 0.0, 0.97);
    float fold = pow(clamp(1.0 - abs(n - w.x) * 1.6, 0.0, 1.0), 4.0) * smoothstep(0.35, 0.7, n);
    // A faint violet where it thins, so its edge reads against the dark sky.
    float rim = smoothstep(reach, reach + 0.12, x) * (1.0 - smoothstep(reach + 0.12, reach + 0.3, x)) * side;
    col = vec3(0.012, 0.006, 0.024) * a + vec3(0.45, 0.25, 0.9) * (fold * 0.35 * a + rim * 0.22);
  } else {
    // Red pulse: a red glow on that side, beating.
    float b = 0.25 + 0.75 * beat(t);
    float v = smoothstep(0.5, 1.05, edge) * smoothstep(0.1, 1.0, side);
    a = v * b * 0.7;
    col = vec3(0.75, 0.06, 0.1) * a;
  }
  a *= uAmt;
  col *= uAmt;
  finalColor = vec4(col, a);
}
