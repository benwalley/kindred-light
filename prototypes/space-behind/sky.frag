// VIS-04: mockup UI-015 rev 4, the sky put together at full size. The nebula comes in small
// (rgb: its light; a: how thickly stars crowd there), and fine star dust is laid over it from a
// tile of stars placed at random (no grid), three times at different sizes and angles so it
// never shows a repeat. The tiles live in the river's space and move with it; a thicker crowd
// shows more of the three, fading smoothly, so no star ever pops on or off. Mipmapped, so stars
// never sparkle as you zoom out.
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
  float crowd = neb.a * uDust;
  if (crowd > 0.0) {
    vec2 p = (vUV * uSize - 0.5 * uSize) / uR.z + uR.xy;
    float tile = max(0.2, uDustSize);
    // Sparse everywhere, more where it is thick, most in the heart of the gas.
    vec3 a = texture(uStars, p / (tile * 1.6)).rgb * smoothstep(0.0, 0.25, crowd);
    vec3 b = texture(uStars, turn(p, 1.1) / (tile * 1.13) + 0.37).rgb * smoothstep(0.2, 0.55, crowd);
    vec3 c = texture(uStars, turn(p, 2.3) / (tile * 0.79) + 0.71).rgb * smoothstep(0.45, 0.9, crowd);
    col += (a + b * 0.85 + c * 0.7) * uDustBright * min(1.0, crowd * 1.5 + 0.3);
  }
  finalColor = vec4(col, 1.0);
}
