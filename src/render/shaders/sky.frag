// VIS-04: the space behind the flock put together at full size (PH3.2, mockup UI-015 rev 7,
// DEC-0102). The nebulae come in from a cache (rgb: their light; a: how visible stars are behind
// them), two caches while a new one fades in, each placed by where it was drawn. Over them: deep
// blue areas and a fine mottling so space is never flat, star clouds as in the Milky Way (patches
// dense with faint stars, glowing gold, cut by dark lanes) and many tiny stars, few bright, from a
// tile of stars placed at random and sampled at several sizes and angles so it never shows a
// repeat. Mipmapped, so nothing sparkles. Every texture sample starts at a point sky.ts works out in
// doubles (uSmp), so a place a million px out is drawn as exactly as home (DEC-0079).
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform sampler2D uStars;
uniform sampler2D uNoise;  // a tile of smooth noise: r star clouds, g dark lanes, b deep blue areas
uniform vec2 uSize;        // the screen, CSS px
uniform float uPpu;        // screen px per sky unit
uniform vec4 uMapA;        // cache A: the camera less its middle (xy, units), its size (zw, units)
uniform vec4 uMapB;
uniform float uFade;       // 0 all A, 1 all B
uniform vec4 uSmp[11];     // each sample: where it starts (xy) and its turn and scale (zw), sky.ts
uniform float uDust;       // how many fine stars, 0 to 2
uniform float uDustBright;
uniform float uClouds;     // star clouds, 0 to 2
uniform vec3 uWarm;        // the glow of star clouds (gold)
uniform vec3 uCool;        // the deep blue tint of space
uniform float uSkyBright;  // everything behind the flock
uniform float uTint;       // how much deep blue
uniform float uAlpha;      // how far the sky is shown, 0 to 1: it fades as a quality tier turns it off or on (PH3.3)
uniform float uTexAmt;     // how mottled empty space is

// Where sample `s` (one of uSmp, indexed by a constant for WebGL 1) reads at `rel`.
vec2 at(vec4 s, vec2 rel) {
  return s.xy + vec2(s.z * rel.x - s.w * rel.y, s.w * rel.x + s.z * rel.y);
}

void main() {
  vec2 rel = (vUV - 0.5) * uSize / uPpu;
  vec4 neb = texture(uTexA, (rel + uMapA.xy) / uMapA.zw + 0.5);
  if (uFade > 0.0) neb = mix(neb, texture(uTexB, (rel + uMapB.xy) / uMapB.zw + 0.5), uFade);
  vec3 col = neb.rgb;
  // Alpha 0 to 0.6: how visible stars are here (dust hides them).
  float vis = clamp(neb.a / 0.6, 0.0, 1.0);
  float cluster = smoothstep(0.62, 1.0, neb.a);
  if (vis > 0.0) {
    // Star clouds: two turned samples of smooth noise, so the pattern never repeats in view.
    float m = texture(uNoise, at(uSmp[0], rel)).r * 0.6 + texture(uNoise, at(uSmp[1], rel)).r * 0.4;
    float lanes = texture(uNoise, at(uSmp[2], rel)).g;
    // Every edge fades gently (the owner on rev 6: they stopped too suddenly).
    float sc = smoothstep(0.44, 0.74, m);
    sc = sc * sc * uClouds;
    // Dark lanes cut the clouds, and thin the stars behind them.
    float dark = smoothstep(0.49, 0.67, lanes) * smoothstep(0.4, 0.62, m);
    sc *= 1.0 - 0.9 * dark;
    float seen = vis * (1.0 - 0.6 * dark);
    // A finer mottling over all of space, so no part of it is flat.
    float tx = texture(uNoise, at(uSmp[3], rel)).g;
    float tw = texture(uNoise, at(uSmp[4], rel)).r;
    float mott = mix(1.0, 0.45 + 1.1 * tx, clamp(uTexAmt, 0.0, 1.5) / 1.5);
    // Space is never flat black: broad soft areas of deep blue.
    float blue = smoothstep(0.38, 0.66, texture(uNoise, at(uSmp[5], rel)).b);
    col += uCool * (0.035 + 0.075 * blue) * uTint * seen * mott;
    vec3 a = texture(uStars, at(uSmp[6], rel)).rgb;
    vec3 b = texture(uStars, at(uSmp[7], rel)).rgb * clamp(uDust, 0.0, 2.0);
    vec3 c = texture(uStars, at(uSmp[8], rel)).rgb * cluster * 0.6;
    // In the clouds: fine stars, and finer still, too many to tell apart, glowing.
    vec3 fine = texture(uStars, at(uSmp[9], rel)).rgb;
    vec3 finer = texture(uStars, at(uSmp[10], rel)).rgb;
    // Many tiny stars everywhere, few bright; far more in the star clouds, which glow gold.
    col += (a * 0.75 + b * 0.3 + c + fine * 0.22 * mott) * seen * uDustBright;
    vec3 gold = mix(uWarm, vec3(1.0, 0.86, 0.62), 0.5);
    col += (fine * 0.9 + finer * 0.55) * sc * vis * uDustBright;
    col += gold * (sc * 0.018 + sc * sc * 0.04) * vis;
    // Faint warm dust drifting through empty space.
    col += gold * 0.014 * smoothstep(0.42, 0.78, tw) * smoothstep(0.35, 0.8, tx) * uTexAmt * seen;
  }
  // Premultiplied: faded, the scene's own star tile shows through (PH3.3, DEC-0104).
  finalColor = vec4(col * uSkyBright * uAlpha, uAlpha);
}
