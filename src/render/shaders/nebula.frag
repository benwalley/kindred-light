// VIS-04: the nebula behind everything (rendering.md pass 1, PH3.1). Layered value noise,
// slowly drifting, drawn into a small texture and scaled up. The noise lattice repeats every
// 289 cells and every layer's frequency is a whole number, so the game wraps the offsets at
// 289 (fx-math.ts) and a place a million px out looks as sharp as home.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform vec2 uSize;     // the screen, CSS px
uniform vec2 uOffset;   // where the camera is, in noise cells, wrapped to [0, 289)
uniform vec2 uDrift;    // how far the clouds have drifted, noise cells, wrapped to [0, 289)
uniform float uScale;   // screen px per noise cell
uniform float uLayers;  // noise layers, 1 to 3 (fewer is cheaper, REN-04)
uniform float uStrength;
uniform vec3 uSpace;    // the colour of empty space
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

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
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  vec2 p = vUV * uSize / uScale + uOffset;
  float n = 0.0;
  float amp = 0.55;
  float total = 0.0;
  vec2 q = p;
  for (int k = 0; k < 3; k++) {
    if (float(k) >= uLayers) break;
    n += amp * noise(q + uDrift * float(k + 1));
    total += amp;
    q *= 2.0;
    amp *= 0.5;
  }
  n /= total;
  float mixer = noise(p + vec2(17.0, 41.0) + uDrift.yx);
  float cloud = smoothstep(0.38, 0.95, n);
  vec3 hue = mix(uColorA, uColorB, smoothstep(0.25, 0.75, mixer));
  hue = mix(hue, uColorC, smoothstep(0.55, 0.9, n * mixer * 1.6));
  finalColor = vec4(uSpace + hue * cloud * uStrength, 1.0);
}
