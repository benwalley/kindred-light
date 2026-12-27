// VIS-04: mockup UI-015 rev 6, the sky put together at full size. The nebula comes in from a
// cache (rgb: its light; a: how visible stars are behind it), two of them while a new one fades in,
// each placed by where it was drawn. Stars are laid over it from a tile of stars placed at random
// (no grid), at different sizes and angles so it never shows a repeat; they live in the sky's
// space and move with it, so none ever pops on or off. Mipmapped, so they never sparkle.
// Rev 6: fewer stars overall and few bright ones (the owner: too busy), and star clouds, as in the
// Milky Way: patches dense with faint stars, too many to tell apart, glowing softly, cut by dark
// lanes of dust where the stars behind are hidden.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform sampler2D uStars;
uniform sampler2D uNoise;  // a tile of smooth noise: r star clouds, g dark lanes
uniform vec2 uSize;        // the screen, CSS px
uniform vec4 uR;           // the camera's noise point (xy), screen px per unit (z)
uniform vec4 uMapA;        // cache A: the camera less its middle (xy, units), its size (zw, units)
uniform vec4 uMapB;
uniform float uFade;       // 0 all A, 1 all B
uniform float uDust;       // how many dust stars, 0 to 2
uniform float uDustSize;   // the tile's size in units (bigger tile: bigger, fewer stars)
uniform float uDustBright;
uniform float uClouds;     // star clouds, 0 to 2
uniform vec3 uWarm;        // the glow of star clouds (gold)
uniform vec3 uCool;        // the deep blue tint of space
uniform float uSkyBright;  // everything behind the flock
uniform float uTint;       // how much deep blue
uniform float uTexAmt;     // how mottled empty space is

vec2 turn(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

void main() {
  vec2 rel = (vUV * uSize - 0.5 * uSize) / uR.z;
  vec4 neb = texture(uTexA, (rel + uMapA.xy) / uMapA.zw + 0.5);
  if (uFade > 0.0) neb = mix(neb, texture(uTexB, (rel + uMapB.xy) / uMapB.zw + 0.5), uFade);
  vec3 col = neb.rgb;
  // Alpha 0 to 0.6: how visible stars are here (dust hides them); above: a cluster's thickness.
  float vis = clamp(neb.a / 0.6, 0.0, 1.0);
  float cluster = smoothstep(0.62, 1.0, neb.a);
  if (vis > 0.0) {
    vec2 p = rel + uR.xy;
    float tile = max(0.2, uDustSize);
    // Star clouds: two turned samples of smooth noise, so the pattern never repeats in view.
    float m = texture(uNoise, p / 15.0).r * 0.6 + texture(uNoise, turn(p, 0.9) / 8.7 + 0.31).r * 0.4;
    float lanes = texture(uNoise, turn(p, 2.1) / 6.1 + 0.57).g;
    // Rev 7: every edge fades gently (the owner: they stopped too suddenly).
    float sc = smoothstep(0.44, 0.74, m);
    sc = sc * sc * uClouds;
    // Dark lanes cut the clouds, and thin the stars behind them.
    float dark = smoothstep(0.49, 0.67, lanes) * smoothstep(0.4, 0.62, m);
    sc *= 1.0 - 0.9 * dark;
    float seen = vis * (1.0 - 0.6 * dark);
    // A finer mottling over all of space, so no part of it is flat (rev 7: more texture).
    float tx = texture(uNoise, turn(p, 1.3) / 3.3 + 0.77).g;
    float tw = texture(uNoise, turn(p, 2.6) / 7.7 + 0.41).r;
    float mott = mix(1.0, 0.45 + 1.1 * tx, clamp(uTexAmt, 0.0, 1.5) / 1.5);
    // Space is never flat black: broad soft areas of deep blue (the owner's references).
    float blue = smoothstep(0.38, 0.66, texture(uNoise, turn(p, 0.4) / 23.0 + 0.13).b);
    col += uCool * (0.035 + 0.075 * blue) * uTint * seen * mott;
    vec3 a = texture(uStars, p / (tile * 1.6)).rgb;
    vec3 b = texture(uStars, turn(p, 1.1) / (tile * 1.13) + 0.37).rgb * clamp(uDust, 0.0, 2.0);
    vec3 c = texture(uStars, turn(p, 2.3) / (tile * 0.79) + 0.71).rgb * cluster * 0.6;
    // In the clouds: fine stars, and finer still, too many to tell apart, glowing.
    vec3 fine = texture(uStars, turn(p, 0.6) / (tile * 0.5) + 0.21).rgb;
    vec3 finer = texture(uStars, turn(p, 1.7) / (tile * 0.26) + 0.53).rgb;
    // Many tiny stars everywhere, few bright; far more in the star clouds, which glow gold.
    col += (a * 0.75 + b * 0.3 + c + fine * 0.22 * mott) * seen * uDustBright;
    vec3 gold = mix(uWarm, vec3(1.0, 0.86, 0.62), 0.5);
    col += (fine * 0.9 + finer * 0.55) * sc * vis * uDustBright;
    col += gold * (sc * 0.018 + sc * sc * 0.04) * vis;
    // Faint warm dust drifting through empty space.
    col += gold * 0.014 * smoothstep(0.42, 0.78, tw) * smoothstep(0.35, 0.8, tx) * uTexAmt * seen;
  }
  finalColor = vec4(col * uSkyBright, 1.0);
}
