// VIS-04: mockup UI-015 rev 6, the nebulae as real gas. The owner on rev 5: the smeared streaks
// look bad (they came from stretching flat noise); real nebulae are clouds. So each nebula is now a
// volume of gas looked through, as Hubble and Webb pictures are: billowing clouds round a hollow
// blown by the hot young stars at its heart, the faces of the clouds that see those stars glowing
// (ionisation fronts), their shadowed insides dark with dust, and thin hot gas glowing between.
// Colour by distance from the stars: the cool colour near them, the main colour far out.
//
// It is far back and moves little, so it is drawn once into a cache a little bigger than the
// screen, a few strips a frame, and drawn again only when the view nears its edge or the zoom
// changes enough (main.ts: SkyCache). vUV runs across the whole cache.
// Behind the gas, rev 5's faint background texture, which the owner liked.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform vec4 uC;         // the cache: its middle (xy, noise units) and size (zw, units)
uniform float uTexel;    // cache texels per unit
uniform float uSteps;    // samples through the gas
uniform float uCount;    // nebulae listed below
uniform vec4 uCx[32];    // each nebula: middle (xy), radius (z), depth of its heart (w, 0 front to 1 back)
uniform vec4 uCp[32];    // its heart's power (x), colour turn (y), hollow size (z), gas (w)
uniform vec4 uCq[32];    // its clouds' scale (x: small ones have finer clouds), how much a shell (y)
uniform float uStrength;
uniform float uSharp;    // 0 soft to 1 crisp cloud edges
uniform float uDust;     // how dark the dense insides are
uniform float uRims;     // how strongly clouds shade themselves: lit faces against dark insides
uniform float uGas;      // how full of clouds each nebula is
uniform float uGlow;     // the light round the hot stars and in the hollows
uniform float uHaze;     // the faint texture behind everything
uniform float uArea;
uniform float uHue;
uniform float uSat;
uniform vec3 uSpace;
uniform vec3 uColorA;    // far from the stars
uniform vec3 uColorB;    // near the stars
uniform vec3 uColorC;    // between
uniform vec3 uColorD;    // the stars' own light
uniform vec3 uColorE;
uniform vec3 uWarm;      // the glow nearest the stars (rev 6, after the owner's references)
uniform vec3 uCool;      // the deep blue of shaded clouds

const float F = 1.7;     // the big clouds' frequency, per unit
const mat2 M = mat2(2.0, 1.0, -1.0, 2.0);
const mat3 R3 = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);

float hash(vec2 p) {
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = hash3(i);
  float b = hash3(i + vec3(1.0, 0.0, 0.0));
  float c = hash3(i + vec3(0.0, 1.0, 0.0));
  float d = hash3(i + vec3(1.0, 1.0, 0.0));
  float e = hash3(i + vec3(0.0, 0.0, 1.0));
  float g = hash3(i + vec3(1.0, 0.0, 1.0));
  float h = hash3(i + vec3(0.0, 1.0, 1.0));
  float k = hash3(i + vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y), mix(mix(e, g, u.x), mix(h, k, u.x), u.y), u.z);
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

// Turned between octaves, so no grid shows. The finer octaves are creased (ridged), so cloud
// surfaces carry crisp wisps and folds rather than soft fuzz.
float fbm3(vec3 p, float octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float total = 0.0;
  p = R3 * p;
  for (int i = 0; i < 7; i++) {
    float w = clamp(octaves - float(i), 0.0, 1.0);
    if (w <= 0.0) break;
    float n = noise3(p);
    if (i >= 2) n = mix(n, 1.0 - abs(2.0 * n - 1.0) - 0.17, 0.75);
    sum += amp * w * n;
    total += amp * w;
    p = R3 * p * 2.03 + vec3(1.7, 9.2, 3.1);
    amp *= 0.48;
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

// Gas density from noise and the local level: crisp or soft at the edge.
float cloud(float n, float level, float soft) {
  return smoothstep(0.0, soft, (n - 0.5) * 3.2 + level);
}

void main() {
  vec2 p = uC.xy + (vUV - 0.5) * uC.zw;
  float oct = clamp(log2(uTexel / (F * 2.6)), 2.0, 5.5);
  float soft = mix(0.5, 0.08, uSharp);

  // The two nebulae nearest in influence here; where two meet, their hearts' light blends.
  float lobes = fbm(p * 0.32 + vec2(3.1, 7.7), 4.0);
  float e1 = 0.0;
  float e2 = 0.0;
  vec4 a1 = vec4(0.0);
  vec4 a2 = vec4(0.0);
  vec4 b1 = vec4(0.0);
  vec4 b2 = vec4(0.0);
  vec4 g1 = vec4(0.0);
  vec4 g2 = vec4(0.0);
  for (int i = 0; i < 32; i++) {
    if (float(i) >= uCount) break;
    vec4 c = uCx[i];
    float d = length(p - c.xy) / c.z * (0.6 + 0.8 * lobes);
    float e = 1.0 - smoothstep(0.25, 1.0, d);
    if (e > e1) {
      e2 = e1; a2 = a1; b2 = b1; g2 = g1;
      e1 = e; a1 = c; b1 = uCp[i]; g1 = uCq[i];
    } else if (e > e2) {
      e2 = e; a2 = c; b2 = uCp[i]; g2 = uCq[i];
    }
  }
  float env = 1.0 - (1.0 - e1) * (1.0 - e2);

  vec3 light = vec3(0.0);
  float T = 1.0;
  if (env > 0.004) {
    float w = e1 + e2;
    vec2 heart = (a1.xy * e1 + a2.xy * e2) / w;
    float R = (a1.z * e1 + a2.z * e2) / w;
    float zc = (a1.w * e1 + a2.w * e2) / w;
    vec4 b = (b1 * e1 + b2 * e2) / w;
    vec4 g = (g1 * e1 + g2 * e2) / w;
    float D = R * 0.8;
    float fs = F * g.x;
    vec3 cA = turnHue(uColorA, b.y);
    vec3 cB = turnHue(uColorB, b.y * 0.5);
    vec3 cC = turnHue(uColorC, b.y);
    vec2 toL = heart - p;
    float n2 = dot(toL, toL) / (R * R);
    float dt = 1.0 / uSteps;
    float z = dt * 0.5;
    float tHeart = 1.0;
    for (int i = 0; i < 64; i++) {
      if (float(i) >= uSteps) break;
      float zz = (z - 0.5) * 2.0;
      float lens = zz * zz;
      vec3 v = vec3(toL, (zc - z) * D);
      float dist = length(v);
      float dh = dist / R;
      // The hollow the hot stars have blown.
      float hollow = 1.0 - smoothstep(b.z * 0.55, b.z, dh);
      float level = -1.05 + env * 1.35 * uGas * b.w - lens * 0.9 - hollow * 1.6;
      // Bubbles: the gas gathered into a thin shell round the star, as in the wreck of a star or
      // a bubble blown by its wind.
      float ring = (dh - 0.8) / 0.07;
      level += g.y * (exp(-ring * ring) * 2.1 - 1.0);
      vec3 q = vec3(p, z * D) * fs;
      float dens = cloud(fbm3(q, oct), level, soft);
      // The heart's light falls off with distance; the gas shades itself from it.
      float rad = b.x / (0.35 + dh * dh * 2.2);
      float ion = 1.0;
      if (dens > 0.003) {
        vec3 L = v / dist;
        float s1 = cloud(fbm3(q + L * 0.09, 3.0), level, soft);
        float s2 = cloud(fbm3(q + L * 0.26, 3.0), level, soft);
        // A thin shell hardly shades itself: it glows all round.
        ion = exp(-(s1 + s2 * 1.4) * uRims * 2.4 * (1.0 - 0.75 * g.y));
      }
      // Warm gold nearest the stars, the main colour further out, the cool colour at the fringe
      // (the owner's references: gold cores, magenta, cyan and blue).
      vec3 colr = mix(uWarm, cA, smoothstep(0.4, 0.8, dh));
      colr = mix(colr, cC, smoothstep(0.8, 1.2, dh) * 0.8);
      // Thin hot gas glows all through the nebula, brightest near the stars.
      float thin = env * (1.0 - lens) * 0.055 * uGlow / (0.4 + dh * dh * 5.0);
      // Shaded gas is deep blue, lit faintly from all round, never black or murky.
      vec3 shade = mix(uCool, cC, 0.25);
      // The brightest fronts run toward cyan-white.
      vec3 lit = mix(colr, mix(cB, vec3(1.0), 0.6), clamp(rad * ion * 0.12, 0.0, 0.45));
      // The thin gas in the hollow glows the cool colour (hot, as OIII is in real ones).
      vec3 hot = mix(cB, vec3(1.0), 0.2);
      light += T * (rad * (lit * dens * ion * 4.4 + hot * thin) + shade * dens * (1.0 - ion) * (0.35 + 0.3 * rad)) * dt * 2.4;
      T *= exp(-dens * uDust * 30.0 * dt);
      if (z < zc) tHeart = T;
      if (T < 0.012) break;
      z += dt;
    }
    // The stars' own light scattered round the heart, seen through whatever is in front.
    vec3 starLight = mix(uColorD, vec3(0.85, 0.92, 1.0), 0.6);
    light += starLight * b.x * tHeart * uGlow * (exp(-n2 * 120.0) * 0.5 + exp(-n2 * 18.0) * 0.12);
  }

  // Behind it all, rev 5's faint texture over the whole sky, so it is never empty.
  vec2 r0 = vec2(fbm(p * 0.3 + vec2(1.0, 7.0), 3.0), fbm(p * 0.3 + vec2(8.0, 3.0), 3.0));
  vec2 r = vec2(fbm(p * 0.6 + 2.0 * r0 + vec2(2.0, 14.0), 4.0), fbm(p * 0.6 + 2.0 * r0 + vec2(11.0, 3.0), 4.0));
  float o2 = clamp(log2(uTexel * 2.4 / 1.5), 3.0, 7.0);
  float fil = pow(ridged(p * 2.4 + 0.8 * r + vec2(4.0, 9.0), o2), mix(2.5, 6.0, uSharp));
  float cirrus = smoothstep(0.42, 0.85, fbm(p * 0.5 + 1.6 * r, o2)) * (0.4 + fil);
  light += T * mix(uColorC, uColorA, r.y) * cirrus * uHaze * 0.12;

  if (uArea > 0.0) light = turnHue(light, (fbm(p * 0.012 + vec2(40.0, 9.0), 3.0) - 0.5) * 7.0 * uArea);
  float grey = dot(light, vec3(0.299, 0.587, 0.114));
  light = max(vec3(0.0), mix(vec3(grey), turnHue(light, uHue), uSat));
  light = 1.0 - exp(-light * uStrength * 1.2);
  // The shoulder pales bright colour; give a little back.
  float lg = dot(light, vec3(0.299, 0.587, 0.114));
  light = clamp(mix(vec3(lg), light, 1.2), 0.0, 1.0);
  float dither = (hash(gl_FragCoord.xy + 17.0) - 0.5) / 255.0;
  // Alpha: how much of what is behind shows through (sky.frag: 0 to 0.6 is star visibility).
  finalColor = vec4(uSpace + light + dither, clamp(T, 0.0, 1.0) * 0.6);
}
