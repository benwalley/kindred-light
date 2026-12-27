// VIS-04: mockup UI-015 rev 4, the sky started over. One great structure, not things scattered
// on a field: a river of glowing gas winding across space, many screens long, lit from its hot
// heart, so the gas has bright rims where it faces the light and dark pillars of dust stand
// against it, pointing at the light. Its colour drifts slowly from area to area. It sits far
// back, so it moves and zooms little (main.ts: depthScale). A faint veil sits a little nearer.
// Value noise whose lattice repeats every 289 cells (the game wraps offsets there, DEC-0079).
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform vec2 uSize;     // the screen, CSS px
uniform vec4 uR;        // the river: noise point at the screen's middle (xy), screen px per unit (z)
uniform vec4 uV;        // the near veil: the same, and how much it shows (w)
uniform float uMode;    // 0 River, 1 Veil (a river of fine strands)
uniform float uStrength;
uniform float uSharp;   // 0 soft to 1 crisp
uniform float uWidth;   // how wide the river is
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

// The river's course: where a slow, wide field crosses one half. Returns how far from the middle
// of the river, in river widths (signed), and the direction to its middle (where the light is).
float course(vec2 p, out vec2 toMiddle) {
  vec2 q = vec2(fbm(p * 0.05, 3.0), fbm(p * 0.05 + vec2(5.2, 1.3), 3.0));
  vec2 w = p * 0.1 + 0.9 * q;
  float n = fbm(w, 3.0);
  float e = 0.25;
  float nx = fbm(w + vec2(e, 0.0), 3.0);
  float ny = fbm(w + vec2(0.0, e), 3.0);
  vec2 g = vec2(nx - n, ny - n);
  toMiddle = -sign(n - 0.5) * g / max(length(g), 1e-5);
  return (n - 0.5) / uWidth;
}

// Gas density at p: billowing clouds, most of the sky's clouds lit in the river, only the
// highest wisps out in the dark, with dark gaps between clouds even in its heart.
float gasAt(vec2 p, vec2 r, float body, float oct) {
  float g = fbm(p * 0.7 + 2.6 * r, oct);
  float c = mix(0.66, 0.36, body);
  float soft = mix(0.3, 0.12, uSharp);
  return smoothstep(c, c + soft, g);
}

// Dust density at p: folded ridges that stand as dark lanes and pillars in the river.
float dustAt(vec2 p, vec2 r, float oct) {
  float soft = mix(0.16, 0.04, uSharp);
  return smoothstep(0.46 - soft, 0.72, ridged(p * 0.9 + 1.6 * r + vec2(13.0, 1.0), oct));
}

void main() {
  vec2 px = vUV * uSize - 0.5 * uSize;
  vec2 p = px / uR.z + uR.xy;
  // Detail down to about 2 px on screen.
  float oct = clamp(log(uR.z * 0.7 / 2.0) / log(LACUNARITY), 2.0, 7.0);

  vec2 L;
  float d = course(p, L);
  float body = exp(-d * d);
  float heart = exp(-d * d * 4.0);
  float outer = exp(-d * d * 0.15);
  // Gas folded over itself: a slow warp, then a finer one warped by it (as rev 2's wisps).
  vec2 r0 = vec2(fbm(p * 0.3 + vec2(1.0, 7.0), 3.0), fbm(p * 0.3 + vec2(8.0, 3.0), 3.0));
  vec2 r = vec2(fbm(p * 0.6 + 2.0 * r0 + vec2(2.0, 14.0), max(2.0, oct - 2.0)),
                fbm(p * 0.6 + 2.0 * r0 + vec2(11.0, 3.0), max(2.0, oct - 2.0)));

  vec3 light;
  float crowd;
  float eps = 0.18;
  if (uMode < 0.5) {
    // River: glowing gas, lit from its heart.
    // The light comes from the river's middle; right on the middle line it has no one side, so
    // the lit edges fade out there rather than flip.
    float sided = smoothstep(0.05, 0.45, abs(d));
    float gas = gasAt(p, r, body, oct);
    float toward = gasAt(p + L * eps, r, body, max(2.0, oct - 2.0));
    float rim = clamp((gas - toward) * 4.0, 0.0, 1.0) * uRims * sided;
    float inRiver = smoothstep(0.03, 0.5, body) * uDust;
    float dust = dustAt(p, r, oct) * inRiver;
    float dustToward = dustAt(p + L * eps * 0.6, r, max(2.0, oct - 2.0)) * inRiver;
    float front = clamp((dust - dustToward) * 3.0, 0.0, 1.0) * uRims * sided;
    float detail = fbm(p * 2.4 + 2.5 * r, oct);
    detail = smoothstep(0.25, 0.8, detail);
    // Colour by how hot: the edge's colour far out, the cool colour, the main, the hot heart.
    float t = clamp(body * 0.75 + gas * 0.25 + rim * 0.35, 0.0, 1.0);
    vec3 hue = mix(uColorE, uColorB, smoothstep(0.05, 0.3, t));
    hue = mix(hue, uColorC, smoothstep(0.25, 0.55, t) * smoothstep(0.35, 0.65, r.x));
    hue = mix(hue, uColorA, smoothstep(0.45, 0.8, t) * smoothstep(0.3, 0.6, r.y + 0.1));
    hue = mix(hue, uColorD, smoothstep(0.75, 1.0, t) * heart * 0.6);
    float glow = gas * (0.04 + 0.85 * body) * (0.2 + 1.3 * detail) + heart * gas * detail * 0.25;
    vec3 rimColour = mix(uColorD, vec3(1.0), 0.35);
    light = hue * glow + rimColour * (rim * gas * 0.5 + front * 0.9) * (0.15 + body);
    light *= 1.0 - dust * 0.93;
    // A faint glow round the river, in its cool colour, fading out into the dark.
    light += uColorB * exp(-d * d * 0.4) * uHaze * 0.06;
    crowd = (0.1 + body * 0.75 + gas * 0.3) * (1.0 - dust * 0.95) + front * 0.4;
  } else {
    // Veil: thin bright filaments (rev 2's Veins), gathered along the river in clumps, over a
    // faint glow of gas, one side the cool colour and the other the main.
    float f = ridged(p * 1.1 + 1.4 * r0, oct);
    float thin = pow(f, mix(2.0, 6.0, uSharp)) * 1.5;
    float clumps = smoothstep(0.3, 0.65, fbm(p * 0.4 + vec2(31.0, 5.0), 3.0));
    float within = exp(-d * d * 0.5);
    float gas = gasAt(p, r, body, max(2.0, oct - 1.0));
    float side = smoothstep(-0.8, 0.8, d + (r.x - 0.5) * 1.5);
    vec3 hue = mix(uColorB, uColorA, side);
    hue = mix(hue, uColorC, smoothstep(0.55, 0.8, r.y) * 0.6);
    hue = mix(hue, uColorD, heart * 0.4);
    light = hue * (thin * within * clumps * 2.2 + gas * body * 0.2);
    light += uColorB * exp(-d * d * 0.4) * uHaze * 0.05;
    crowd = 0.1 + body * 0.55 + thin * within * clumps * 0.4;
  }

  // The colour drifts from area to area across the sky.
  if (uArea > 0.0) light = turnHue(light, (fbm(p * 0.012 + vec2(40.0, 9.0), 3.0) - 0.5) * 7.0 * uArea);

  // The near veil: faint wisps a little nearer, which slide over the river as you fly.
  if (uV.w > 0.0) {
    vec2 v = px / uV.z + uV.xy;
    float vo = clamp(log(uV.z / 2.0) / log(LACUNARITY), 2.0, 6.0);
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
