// VIS-04: mockup UI-015 rev 2, the sky put together at full size. The nebula comes in small
// (rgb: its light; a: how thickly stars crowd there), and fine star dust is added on top, packed
// where the gas is, as in a photograph of the Milky Way. Dust stars live in the far slice's noise
// space, in levels of cells each half the last, so they move and zoom with that slice, keep an
// even number on screen at every zoom, and the work per pixel stays fixed (DEC-0079).
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec2 uSize;     // the screen, CSS px
uniform vec4 uS0;       // the far slice: noise cell at the middle (xy), screen px per cell (z)
uniform float uDust;    // how many dust stars, 0 to 2
uniform float uDustSize;
uniform float uDustBright;

float hash(vec2 p) {
  p = mod(p, 4096.0);
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// One level of dust: `cells` cells per noise cell; a cell holds a star if its hash is under
// `crowd`, fading in over a margin rather than popping on, so a star near the edge of a crowd
// never flickers as the picture shifts by a fraction of a pixel.
vec3 dustLevel(vec2 px, float cells, float crowd, float fade) {
  vec2 g = ((px - 0.5 * uSize) / uS0.z + uS0.xy) * cells;
  vec2 c = floor(g);
  vec2 salt = vec2(cells * 0.731, cells * 1.37);
  float h = hash(c + salt);
  float there = clamp((crowd - h) / 0.12, 0.0, 1.0);
  if (there <= 0.0) return vec3(0.0);
  vec2 at = c + 0.3 + 0.4 * vec2(hash(c + salt + 3.1), hash(c + salt + 7.7));
  float cellPx = uS0.z / cells;
  vec2 d = (g - at) * cellPx;
  float b = hash(c + salt + 11.3);
  // Kept well inside its cell, so no star is ever cut off at the cell's edge.
  float r = min((0.42 + 0.6 * b * b) * uDustSize, 0.15 * cellPx);
  float light = (0.2 + 0.8 * b * b * b) * exp(-dot(d, d) / (r * r)) * fade * there;
  // Mostly white; some faintly blue, some faintly gold.
  float t = hash(c + salt + 19.9);
  vec3 tint = t < 0.6 ? vec3(0.9, 0.93, 1.0) : (t < 0.85 ? vec3(0.75, 0.85, 1.0) : vec3(1.0, 0.88, 0.72));
  return tint * light;
}

void main() {
  vec4 neb = texture(uTexture, vUV);
  vec3 col = neb.rgb;
  float crowd = clamp(neb.a * uDust, 0.0, 1.0);
  if (crowd > 0.01 && uDust > 0.0) {
    vec2 px = vUV * uSize;
    // The finest level has cells of 3 to 6 px on screen and fades in as it grows, the coarsest
    // fades out as it does, two between always show: the count on screen stays even, no pops.
    float lv = floor(log2(uS0.z / 6.0));
    float f = fract(log2(uS0.z / 6.0));
    vec3 dust = dustLevel(px, exp2(lv + 1.0), crowd, f);
    dust += dustLevel(px, exp2(lv), crowd, 1.0);
    dust += dustLevel(px, exp2(lv - 1.0), crowd, 1.0);
    dust += dustLevel(px, exp2(lv - 2.0), crowd, 1.0 - f);
    col += dust * uDustBright;
  }
  finalColor = vec4(col, 1.0);
}
