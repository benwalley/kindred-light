// VIS-04: the nebulae behind the flock (PH3.2, mockup UI-015 rev 7, DEC-0102). Each is a volume of
// gas looked through, as Hubble and Webb pictures are: billowing clouds round a hollow blown by the
// hot young stars at its heart, lit gold on the faces that see them, deep blue where they shade
// themselves, dark with dust inside, thin hot gas glowing between; small ones (a shell round one
// star, a compact knot) between the great ones. Behind it all a faint texture over the whole sky.
//
// It sits far back and moves little, so nebula.ts draws it into a cache a little bigger than the
// screen, a few strips a frame; vUV runs across the whole cache. Every place is drawn as exactly
// a million px out as at home (DEC-0079): positions here are relative to the cache's middle, and
// where the noise starts (in each 2D layer, and in each octave of the gas) is worked out in doubles
// by nebula.ts and wrapped where the noise lattice repeats (289 cells: every hash here wraps there).
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform vec2 uSize;      // the cache's size, sky units (its middle is the origin here)
uniform float uTexel;    // cache texels per unit
uniform float uSteps;    // samples through the gas
uniform float uCount;    // nebulae listed below
uniform vec4 uCx[32];    // each nebula: middle (xy, from the cache's middle), radius (z), depth of its heart (w)
uniform vec4 uCp[32];    // its heart's power (x), colour turn (y), hollow size (z), gas (w)
uniform vec4 uCq[32];    // octaves finer than the great ones (x: small ones have finer clouds), how much a shell (y)
uniform vec2 uLobes;     // where each 2D layer starts, wrapped (nebula.ts)
uniform vec2 uWarp0;
uniform vec2 uWarp1;
uniform vec2 uFil;
uniform vec2 uCirrus;
uniform vec3 uG[9];      // where the gas noise starts in each octave, wrapped (nebula.ts)
uniform vec3 uAreaTurn;  // the colour's drift by area: its turn at the middle (x) and change per unit (yz)
uniform float uStrength;
uniform float uSharp;    // 0 soft to 1 crisp cloud edges
uniform float uDust;     // how dark the dense insides are
uniform float uRims;     // how strongly clouds shade themselves: lit faces against dark insides
uniform float uGas;      // how full of clouds each nebula is
uniform float uGlow;     // the light round the hot stars and in the hollows
uniform float uHaze;     // the faint texture behind everything
uniform float uHue;
uniform float uSat;
uniform vec3 uSpace;
uniform vec3 uColorA;    // far from the stars
uniform vec3 uColorB;    // near the stars
uniform vec3 uColorC;    // between
uniform vec3 uColorD;    // the stars' own light
uniform vec3 uWarm;      // the glow nearest the stars
uniform vec3 uCool;      // the deep blue of shaded clouds

const float F = 1.7;           // the gas noise's first octave, cells per unit (nebula.ts: GAS_FREQ)
const float LACUNARITY = 2.03; // each octave this much finer (nebula.ts)
const float LOG2_AMP = -1.0589; // log2(0.48): each octave this much fainter
const mat2 M = mat2(2.0, 1.0, -1.0, 2.0);
// The gas octaves turn by this between octaves, so no grid shows (nebula.ts turns the starts the same).
const mat3 R3 = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);

float hash(vec2 p) {
  p = mod(p, 289.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash3(vec3 p) {
  p = fract(mod(p, 289.0) * 0.1031);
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

// The lattice repeats every 289 cells and M is whole, so wrapping each octave changes nothing but
// keeps the numbers small.
float fbm(vec2 p, float octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float total = 0.0;
  for (int i = 0; i < 8; i++) {
    float w = clamp(octaves - float(i), 0.0, 1.0);
    if (w <= 0.0) break;
    sum += amp * w * noise(p);
    total += amp * w;
    p = mod(M * p + vec2(17.0, 31.0), 289.0);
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
    p = mod(M * p + vec2(23.0, 7.0), 289.0);
    amp *= 0.5;
  }
  return sum / max(total, 1e-4);
}

// The gas: `v` is the place less the cache's middle, in first-octave cells (depth in z); octave i
// is the noise at uG[i] plus v turned and scaled i times. Octaves below `shift` fade out (small
// nebulae start finer), the finer ones are creased (ridged), so cloud surfaces carry crisp wisps
// and folds rather than soft fuzz.
float fbm3(vec3 v, float shift, float octaves) {
  v = R3 * v;
  float end = shift + octaves;
  float sum = 0.0;
  float total = 0.0;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    if (fi >= end) break;
    float j = fi - shift;
    float w = clamp(j + 1.0, 0.0, 1.0) * clamp(end - fi, 0.0, 1.0);
    if (w > 0.0) {
      float n = noise3(uG[i] + v);
      n = mix(n, 1.0 - abs(2.0 * n - 1.0) - 0.17, 0.75 * clamp(j - 1.0, 0.0, 1.0));
      float a = w * exp2(j * LOG2_AMP);
      sum += a * n;
      total += a;
    }
    v = R3 * v * LACUNARITY;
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
  vec2 p = (vUV - 0.5) * uSize;
  float oct = clamp(log2(uTexel / (F * 2.6)), 2.0, 5.5);
  float soft = mix(0.5, 0.08, uSharp);

  // The two nebulae nearest in influence here; where two meet, their hearts' light blends.
  float lobes = fbm(uLobes + p * 0.32 + vec2(3.1, 7.7), 4.0);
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
  if (e2 <= 0.0) {
    a2 = a1; b2 = b1; g2 = g1;
  }

  vec3 light = vec3(0.0);
  float T = 1.0;
  if (env > 0.004) {
    float w = e1 + e2;
    float w1 = e1 / w;
    float w2 = e2 / w;
    float R = a1.z * w1 + a2.z * w2;
    float zc = a1.w * w1 + a2.w * w2;
    vec4 b = b1 * w1 + b2 * w2;
    vec4 g = g1 * w1 + g2 * w2;
    float D = R * 0.8;
    float shift = g.x;
    // Light reaches this far through the gas, in first-octave cells (finer clouds: shorter).
    float reach = 1.0 / exp2(shift * log2(LACUNARITY));
    vec3 cA = turnHue(uColorA, b.y);
    vec3 cB = turnHue(uColorB, b.y * 0.5);
    vec3 cC = turnHue(uColorC, b.y);
    // Each heart's place from here. Where two nebulae meet, their distances are blended, never
    // their hearts: a blended heart can keep pace with the pixel along a line and draw a seam.
    vec2 to1 = a1.xy - p;
    vec2 to2 = a2.xy - p;
    float D1 = a1.z * 0.8;
    float D2 = a2.z * 0.8;
    float dt = 1.0 / uSteps;
    float z = dt * 0.5;
    float tHeart = 1.0;
    for (int i = 0; i < 64; i++) {
      if (float(i) >= uSteps) break;
      float zz = (z - 0.5) * 2.0;
      float lens = zz * zz;
      vec3 v1 = vec3(to1, (a1.w - z) * D1);
      vec3 v2 = vec3(to2, (a2.w - z) * D2);
      float d1 = max(length(v1), 1e-4);
      float d2 = max(length(v2), 1e-4);
      float dh = d1 / a1.z * w1 + d2 / a2.z * w2;
      // The hollow the hot stars have blown.
      float hollow = 1.0 - smoothstep(b.z * 0.55, b.z, dh);
      float level = -1.05 + env * 1.35 * uGas * b.w - lens * 0.9 - hollow * 1.6;
      // Bubbles: the gas gathered into a thin shell round the star, as in the wreck of a star or
      // a bubble blown by its wind.
      float ring = (dh - 0.8) / 0.07;
      level += g.y * (exp(-ring * ring) * 2.1 - 1.0);
      vec3 q = vec3(p, z * D) * F;
      float dens = cloud(fbm3(q, shift, oct), level, soft);
      // The heart's light falls off with distance; the gas shades itself from it.
      float rad = b.x / (0.35 + dh * dh * 2.2);
      float ion = 1.0;
      if (dens > 0.003) {
        vec3 toward = v1 / d1 * w1 + v2 / d2 * w2;
        float tl = length(toward);
        vec3 L = tl > 1e-3 ? toward / tl : v1 / d1;
        float s1 = cloud(fbm3(q + L * 0.09 * reach, shift, 3.0), level, soft);
        float s2 = cloud(fbm3(q + L * 0.26 * reach, shift, 3.0), level, soft);
        // A thin shell hardly shades itself: it glows all round.
        ion = exp(-(s1 + s2 * 1.4) * uRims * 2.4 * (1.0 - 0.75 * g.y));
      }
      // Warm gold nearest the stars, the main colour further out, the cool colour at the fringe.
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
    // The stars' own light scattered round each heart, seen through whatever is in front.
    vec3 starLight = mix(uColorD, vec3(0.85, 0.92, 1.0), 0.6);
    float n1 = dot(to1, to1) / (a1.z * a1.z);
    float n2 = dot(to2, to2) / (a2.z * a2.z);
    float halo1 = b1.x * (exp(-n1 * 120.0) * 0.5 + exp(-n1 * 18.0) * 0.12);
    float halo2 = b2.x * (exp(-n2 * 120.0) * 0.5 + exp(-n2 * 18.0) * 0.12);
    light += starLight * tHeart * uGlow * (halo1 * w1 + halo2 * w2);
  }

  // Behind it all a faint texture over the whole sky, so it is never empty.
  vec2 r0 = vec2(fbm(uWarp0 + p * 0.3 + vec2(1.0, 7.0), 3.0), fbm(uWarp0 + p * 0.3 + vec2(8.0, 3.0), 3.0));
  vec2 r = vec2(fbm(uWarp1 + p * 0.6 + 2.0 * r0 + vec2(2.0, 14.0), 4.0), fbm(uWarp1 + p * 0.6 + 2.0 * r0 + vec2(11.0, 3.0), 4.0));
  float o2 = clamp(log2(uTexel * 2.4 / 1.5), 3.0, 7.0);
  float fil = pow(ridged(uFil + p * 2.4 + 0.8 * r + vec2(4.0, 9.0), o2), mix(2.5, 6.0, uSharp));
  float cirrus = smoothstep(0.42, 0.85, fbm(uCirrus + p * 0.5 + 1.6 * r, o2)) * (0.4 + fil);
  light += T * mix(uColorC, uColorA, r.y) * cirrus * uHaze * 0.12;

  light = turnHue(light, uAreaTurn.x + dot(uAreaTurn.yz, p));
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
