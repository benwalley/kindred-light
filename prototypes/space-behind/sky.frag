// VIS-04: mockup UI-015 rev 5, the sky put together at full size. The nebula comes in (rgb: its
// light; a: how visible stars are there, and the clusters), and fine stars are laid over it from
// a tile of stars placed at random (no grid), at different sizes and angles so it never shows a
// repeat. The tiles live in the sky's space and move with it, and change only smoothly, so no
// star ever pops on or off. Mipmapped, so stars never sparkle as you zoom out.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform sampler2D uStars;
uniform vec2 uSize;      // the screen, CSS px
uniform vec4 uR;         // the river: noise point at the middle (xy), screen px per unit (z)
uniform float uDust;     // how many dust stars, 0 to 2
uniform float uDustSize; // the tile's size in river units (bigger tile: bigger, fewer stars)
uniform float uDustBright;

vec2 turn(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

void main() {
  vec4 neb = texture(uTexture, vUV);
  vec3 col = neb.rgb;
  // Alpha 0 to 0.6: how visible stars are here (dust hides them); above: a cluster's thickness.
  float vis = clamp(neb.a / 0.6, 0.0, 1.0);
  float cluster = smoothstep(0.62, 1.0, neb.a);
  if (vis > 0.0) {
    vec2 p = (vUV * uSize - 0.5 * uSize) / uR.z + uR.xy;
    float tile = max(0.2, uDustSize);
    // Stars everywhere, as bright in dark space as anywhere; a third, finer layer only in the
    // clusters at the hearts of the nebulae.
    vec3 a = texture(uStars, p / (tile * 1.6)).rgb;
    vec3 b = texture(uStars, turn(p, 1.1) / (tile * 1.13) + 0.37).rgb * clamp(uDust, 0.0, 1.0);
    vec3 c = texture(uStars, turn(p, 2.3) / (tile * 0.79) + 0.71).rgb * cluster * uDust * 0.6;
    col += (a + b * 0.8 + c) * vis * uDustBright;
  }
  finalColor = vec4(col, 1.0);
}
