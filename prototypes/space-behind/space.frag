// VIS-04: mockup UI-015, the nebula as gas you fly through. Up to four slices of gas at
// different depths, each moving and zooming with the camera by its own amount, so the cloud
// slides apart and opens round you as you travel. Noise detail is added as you zoom in, so it
// never blurs. Value noise whose lattice repeats every 289 cells, stepped by the whole-number
// matrix M, so the picture repeats every 289 cells and the game can wrap offsets (DEC-0079).
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform vec2 uSize;     // the screen, CSS px
// Per slice, far to near: noise cell at the screen's middle (xy), screen px per cell (z),
// how much it shows (w, 0 for an unused slice).
uniform vec4 uS0;
uniform vec4 uS1;
uniform vec4 uS2;
uniform vec4 uS3;
uniform vec2 uDrift;    // slow drift, noise cells, wrapped
uniform float uMode;    // 0 Now, 1 Wisps, 2 Veins, 3 Dust, 4 Lit, 5 Band, 6 Objects
uniform float uStrength;
uniform float uSharp;   // 0 soft to 1 crisp
uniform float uHue;     // radians round the colour wheel
uniform float uSat;     // 0 grey to 1.5 vivid
uniform float uStarsLit; // how strongly embedded stars light the gas (Lit)
uniform float uCover;   // how much of the sky has gas, 0 to 1
uniform float uObjMany; // Objects: the share of cells that hold one, 0 to 1
uniform float uMixed;   // 1: each nebula takes its own hue
uniform vec3 uSpace;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform vec3 uColorD;  // a band's hot core
uniform vec3 uColorE;  // the gas's cool outer edge

// How thickly stars crowd here, 0 to 1, for the full-size pass's star dust (sky.frag).
float gCrowd = 0.0;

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

// Octaves fade in by `octaves` (a fraction fades the last in), so zooming adds detail smoothly.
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

// Hot stars inside the gas: one in some cells of a coarse grid; returns their light here.
float starLight(vec2 p, out float core) {
  vec2 g = p / 1.6;
  vec2 cell = floor(g);
  float light = 0.0;
  core = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 c = cell + vec2(float(x), float(y));
      float h = hash(c + vec2(91.0, 47.0));
      if (h < 0.55) continue;
      vec2 at = c + vec2(hash(c + vec2(3.0, 5.0)), hash(c + vec2(8.0, 1.0)));
      vec2 d = (g - at) * 1.6;
      float d2 = dot(d, d);
      float power = (h - 0.55) / 0.45;
      light += power * power / (1.0 + d2 * 6.0);
      core += power * exp(-d2 * 900.0);
    }
  }
  return light;
}

vec3 shift(vec3 c) {
  float grey = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 k = vec3(0.57735);
  float cs = cos(uHue);
  vec3 turned = c * cs + cross(k, c) * sin(uHue) + k * dot(k, c) * (1.0 - cs);
  return max(vec3(0.0), mix(vec3(grey), turned, uSat));
}

// Band: a river of light winding across the sky, like the Milky Way seen from inside: a hot
// core, cooler gas out to a teal edge, dark dust lanes along it, and stars crowded into it.
vec4 band(vec2 p, float oct, float soft) {
  vec2 q = vec2(fbm(p * 0.3 + uDrift * 0.3, 3.0), fbm(p * 0.3 + vec2(5.2, 1.3), 3.0));
  float n = fbm(p * 0.16 + 0.9 * q, 4.0);
  float d = abs(n - 0.5) / 0.065;
  float body = exp(-d * d);
  float core = exp(-d * d * 5.0);
  float fine = fbm(p + 2.2 * q + vec2(3.0, 9.0), oct);
  float wisp = smoothstep(0.38 - soft, 0.72 + soft * 0.3, fine);
  float lanes = smoothstep(0.5 - soft * 0.5, 0.82, ridged(p * 0.9 + 1.6 * q + vec2(7.0, 2.0), oct));
  lanes *= smoothstep(0.15, 0.7, body);
  vec3 hue = mix(uColorE, uColorB, smoothstep(0.02, 0.35, body));
  hue = mix(hue, uColorA, smoothstep(0.3, 0.75, body));
  hue = mix(hue, uColorC, smoothstep(0.45, 0.95, body * (0.4 + fine)));
  hue = mix(hue, uColorD, core * smoothstep(0.35, 0.75, fine));
  // A faint haze far out, so the band melts into the dark rather than stopping.
  float haze = exp(-d * d * 0.12) * 0.12;
  vec3 light = hue * (haze + body * (0.2 + 0.85 * wisp) + core * 0.5 * wisp);
  light *= 1.0 - lanes * 0.9;
  gCrowd += (haze * 1.5 + body * (0.35 + 0.65 * wisp)) * (1.0 - lanes * 0.85);
  return vec4(light, 0.0);
}

// ---------- Objects (rev 3): distinct things far away, in dark space with stars between ----------
// Each takes `d`, its own space (-1 to 1 across it), `h`, its own random number, and `px`, screen
// px per unit of d (for detail). They add to gCrowd where stars should crowd.

vec3 rot(vec3 c, float a) {
  vec3 k = vec3(0.57735);
  float cs = cos(a);
  return max(vec3(0.0), c * cs + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cs));
}
float octFor(float px) {
  return clamp(log(max(px, 1.0) / 3.0) / log(LACUNARITY), 1.0, 6.0);
}
vec2 turn(vec2 d, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * d.x - s * d.y, s * d.x + c * d.y);
}

// An emission nebula: veins of glowing gas round young stars, ragged at its edge, cut by dust.
vec3 nebulaObj(vec2 d, float h, float px) {
  float r = length(d);
  float edge = r + (fbm(d * 1.8 + h * 50.0, 3.0) - 0.5) * 0.9;
  float env = (1.0 - smoothstep(0.2, 0.95, edge)) * (1.0 - smoothstep(1.0, 1.25, r));
  if (env <= 0.0) return vec3(0.0);
  float o = octFor(px / 3.0);
  vec2 q = vec2(fbm(d * 1.5 + h * 20.0, 3.0), fbm(d * 1.5 + h * 31.0 + 4.0, 3.0));
  float f = ridged(d * 3.0 + 1.6 * q + h * 70.0, o);
  float thin = pow(f, mix(2.0, 6.0, uSharp));
  float glow = fbm(d * 2.0 + 2.0 * q + h * 9.0, o);
  float lanes = smoothstep(0.5, 0.85, ridged(d * 2.2 + 2.2 * q + h * 13.0, o));
  vec3 hue = mix(uColorA, uColorB, smoothstep(0.35, 0.65, q.x));
  hue = mix(hue, uColorC, smoothstep(0.5, 0.8, q.y));
  if (uMixed > 0.5) hue = rot(hue, (h - 0.5) * 5.0);
  float heart = smoothstep(0.55, 0.0, r);
  hue = mix(hue, uColorD, heart * 0.5);
  gCrowd += env * (0.2 + 0.6 * heart) * (1.0 - lanes * 0.8);
  return hue * env * (glow * glow * 0.6 + thin * 1.9 + heart * 0.25) * (1.0 - lanes * 0.85);
}

// A spiral galaxy, tilted: a warm bulge, blue arms with pink knots of new stars, dust along them.
vec3 spiralObj(vec2 d, float h, float px) {
  d = turn(d, h * 6.283);
  d.y /= 0.28 + 0.72 * fract(h * 7.31);
  float r = length(d);
  if (r > 1.0) return vec3(0.0);
  float th = atan(d.y, d.x);
  float twist = 2.5 + 2.5 * fract(h * 3.7);
  float wind = 2.0 * (th - log(r + 0.02) * twist);
  float arm = 0.5 + 0.5 * cos(wind);
  float clump = fbm(d * 7.0 + h * 40.0, octFor(px / 7.0));
  float fade = 1.0 - smoothstep(0.55, 1.0, r);
  float disk = exp(-r * 4.0) * fade;
  float bulge = exp(-r * r * 60.0);
  float arms = pow(arm, 2.2) * (0.35 + 1.3 * clump);
  float lane = pow(0.5 + 0.5 * cos(wind - 0.75), 10.0) * smoothstep(0.04, 0.2, r);
  vec3 knot = vec3(1.0, 0.42, 0.72) * smoothstep(0.62, 0.8, clump) * arm;
  vec3 light = vec3(1.0, 0.84, 0.62) * (bulge * 1.7 + disk * 0.3);
  light += (vec3(0.6, 0.74, 1.0) * arms + knot * 1.6) * disk * 1.7;
  light *= 1.0 - lane * 0.65;
  gCrowd += disk * 0.5;
  return light * (0.7 + 0.6 * fract(h * 13.1));
}

// An elliptical galaxy: a smooth warm glow, brightest at its heart.
vec3 ellipticalObj(vec2 d, float h) {
  d = turn(d, h * 6.283);
  d.y /= 0.45 + 0.55 * fract(h * 5.3);
  float r2 = dot(d, d);
  float fade = 1.0 - smoothstep(0.5, 1.0, r2);
  return vec3(1.0, 0.84, 0.66) * (exp(-r2 * 8.0) * 0.45 + exp(-r2 * 90.0) * 0.9) * fade;
}

// A globular cluster: a ball of thousands of old stars (drawn by sky.frag) round a faint glow.
vec3 clusterObj(vec2 d) {
  float r2 = dot(d, d);
  gCrowd += exp(-r2 * 4.0) * 1.8 * (1.0 - smoothstep(0.7, 1.0, r2));
  return vec3(1.0, 0.9, 0.76) * exp(-r2 * 12.0) * 0.4;
}

// A ring nebula: a shell of gas thrown off by a dying star, white dwarf at its heart.
vec3 ringObj(vec2 d, float h, float px) {
  d = turn(d, h * 6.283);
  d.y /= 0.7 + 0.3 * fract(h * 2.9);
  float r = length(d);
  if (r > 1.0) return vec3(0.0);
  float n = fbm(d * 4.0 + h * 30.0, octFor(px / 4.0));
  float ring = exp(-pow((r - 0.55 - (n - 0.5) * 0.3) / 0.14, 2.0));
  vec3 col = mix(uColorB, uColorA, smoothstep(0.35, 0.75, r));
  if (uMixed > 0.5) col = rot(col, (h - 0.5) * 5.0);
  return col * (ring * (0.5 + 1.4 * n) + exp(-r * r * 6.0) * 0.3) + vec3(0.9, 0.95, 1.0) * exp(-r * r * 700.0) * 1.6;
}

// One layer of objects in cells: each cell holds at most one, kept within a cell and a half of
// its centre, so each pixel looks at only its own cell and the eight round it (DEC-0079).
vec3 objects(vec2 g, float cellPx, float seed, bool tiny) {
  vec2 cell = floor(g);
  vec3 light = vec3(0.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 c = cell + vec2(float(x), float(y));
      vec2 salt = vec2(seed * 17.0, seed * 29.0);
      if (hash(c + salt) > (tiny ? 0.7 : uObjMany)) continue;
      vec2 at = c + 0.5 + (vec2(hash(c + salt + 3.7), hash(c + salt + 9.1)) - 0.5) * 0.4;
      float kind = hash(c + salt + 5.3);
      float hh = hash(c + salt + 21.7);
      float R;
      if (tiny) R = 0.1 + 0.18 * hh * hh;
      else if (kind < 0.38) R = 0.42 + 0.18 * hh;
      else if (kind < 0.62) R = 0.2 + 0.25 * hh;
      else if (kind < 0.72) R = 0.12 + 0.15 * hh;
      else if (kind < 0.86) R = 0.1 + 0.1 * hh;
      else R = 0.07 + 0.08 * hh;
      vec2 d = (g - at) / R;
      if (dot(d, d) > 1.6) continue;
      float px = R * cellPx;
      if (tiny) {
        float keep = gCrowd;
        light += (kind < 0.6 ? spiralObj(d, hh, px) : ellipticalObj(d, hh)) * (0.25 + 0.4 * hh);
        gCrowd = keep;
      } else if (kind < 0.38) light += nebulaObj(d, hh, px);
      else if (kind < 0.62) light += spiralObj(d, hh, px);
      else if (kind < 0.72) light += ellipticalObj(d, hh);
      else if (kind < 0.86) light += clusterObj(d);
      else light += ringObj(d, hh, px);
    }
  }
  return light;
}

// One slice of gas at noise point `p`, with `oct` octaves; `seed` keeps slices different.
// rgb is light it adds; a is how much it darkens what is behind it (Dust).
vec4 slice(vec2 p, float oct, float seed) {
  p += vec2(seed * 37.0, seed * 59.0);
  float soft = mix(0.3, 0.04, uSharp);
  if (uMode < 0.5) {
    // Now: the PH3.1 clouds.
    float n = fbm(p + uDrift, 3.0);
    float mixer = noise(p + vec2(17.0, 41.0) + uDrift.yx);
    float cloud = smoothstep(0.38, 0.95, n);
    vec3 hue = mix(uColorA, uColorB, smoothstep(0.25, 0.75, mixer));
    hue = mix(hue, uColorC, smoothstep(0.55, 0.9, n * mixer * 1.6));
    return vec4(hue * cloud, 0.0);
  }
  if (uMode > 4.5 && uMode < 5.5 && seed < 0.5) return band(p, oct, soft);
  bool veins = (uMode > 1.5 && uMode < 2.5) || uMode > 5.5;
  if (!veins && (uMode < 1.5 || uMode > 3.5)) {
    // Wisps (and Lit's gas): gas folded over itself twice.
    float o = max(2.0, oct - 1.0);
    vec2 q = vec2(fbm(p + uDrift, 3.0), fbm(p + vec2(5.0, 9.0) - uDrift, 3.0));
    vec2 r = vec2(fbm(p + 3.0 * q + vec2(2.0, 14.0), o), fbm(p + 3.0 * q + vec2(11.0, 3.0), o));
    float v = fbm(p + 3.5 * r, oct);
    float gas = smoothstep(0.48 - soft, 0.62 + soft * 0.5, v);
    gas *= gas;
    vec3 hue = mix(uColorA, uColorB, clamp(q.x * 1.6 - 0.3, 0.0, 1.0));
    hue = mix(hue, uColorC, clamp(r.y * 2.0 - 0.9, 0.0, 1.0));
    if (uMode > 3.5 && uMode < 4.5) {
      float core;
      float light = starLight(p, core) * uStarsLit;
      // Gas glows where stars light it: white-hot near, its own colour further out.
      vec3 lit = mix(hue, vec3(1.0, 0.95, 0.88), clamp(light * 0.35, 0.0, 0.8));
      return vec4(lit * gas * (0.3 + 3.5 * light) + vec3(1.0, 0.96, 0.9) * core * 2.0, 0.0);
    }
    // In Band, these are thin veils at nearer depths that slide over the band.
    return vec4(hue * gas * (uMode > 4.5 ? 0.55 : 1.4), 0.0);
  }
  if (veins) {
    // Veins (and Objects' near veil): thin bright filaments where a slow, wide cloud gathers them.
    vec2 q = vec2(fbm(p * 0.5 + uDrift, 3.0), fbm(p * 0.5 + vec2(7.0, 2.0) - uDrift, 3.0));
    float f = ridged(p + 1.4 * q, oct);
    float thin = pow(f, mix(2.0, 7.0, uSharp));
    float where = smoothstep(0.3, 0.75, fbm(p * 0.5 + vec2(31.0, 5.0), 3.0));
    vec3 hue = mix(uColorB, uColorA, q.y);
    hue = mix(hue, uColorC, smoothstep(0.55, 0.8, q.x));
    return vec4(hue * thin * where * 2.6, 0.0);
  }
  // Dust: glowing cloud, cut by dark lanes that hide what is behind them.
  vec2 q = vec2(fbm(p + uDrift, 3.0), fbm(p + vec2(3.0, 8.0) - uDrift, 3.0));
  float glow = smoothstep(0.42 - soft, 0.7 + soft * 0.5, fbm(p + 1.2 * q, oct));
  float lanes = smoothstep(0.4 + soft, 0.78, ridged(p + 2.0 * q + vec2(13.0, 1.0), oct));
  vec3 hue = mix(uColorA, uColorC, q.x);
  hue = mix(hue, uColorB, smoothstep(0.5, 0.9, glow));
  return vec4(hue * glow * (1.0 - lanes) * 1.3, lanes * 0.85);
}

vec3 addSlice(vec3 col, vec4 s, float seed) {
  if (s.w <= 0.0) return col;
  vec2 p = (vUV * uSize - 0.5 * uSize) / s.z + s.xy;
  if (uMode > 5.5 && seed != 1.0) return col + objects(p, s.z, seed, seed > 1.5) * s.w;
  // Detail to about 3 px on screen, at most 8 layers.
  float oct = clamp(log(s.z / 3.0) / log(LACUNARITY), 2.0, 8.0);
  vec4 g = slice(p, oct, seed);
  if (uMode > 0.5 && !(uMode > 4.5 && seed < 0.5)) {
    // Gas gathers in great clouds with dark space between, so you fly from one into the next.
    float wide = fbm(p * 0.25 + vec2(seed * 13.0, seed * 7.0), 4.0);
    float c = 0.6 - uCover * 0.24;
    g *= smoothstep(c - 0.1, c + 0.06, wide);
  }
  // Stars crowd where the gas glows, and thin out behind dust. Only the far slice counts: the
  // dust stars live in its space and move with it, so no cloud slides across them and makes
  // them come and go.
  if (seed < 0.5 && !(uMode > 4.5 && uMode < 5.5)) gCrowd = gCrowd * (1.0 - g.a * s.w) + dot(g.rgb, vec3(0.3, 0.5, 0.2)) * 0.7 * s.w;
  return col * (1.0 - g.a * s.w) + g.rgb * s.w;
}

void main() {
  vec3 col = vec3(0.0);
  col = addSlice(col, uS0, 0.0);
  col = addSlice(col, uS1, 1.0);
  col = addSlice(col, uS2, 2.0);
  col = addSlice(col, uS3, 3.0);
  // A little noise so smooth gradients never band on a phone screen.
  float dither = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  // A soft shoulder: bright gas rolls off towards white but keeps its colour, never a flat blowout.
  vec3 lit = shift(col) * uStrength;
  lit = 1.0 - exp(-lit * 1.15);
  finalColor = vec4(uSpace + lit + dither, clamp(0.05 + gCrowd, 0.0, 1.0));
}
