// VIS-02: one pass of the bloom blur (rendering.md pass 8, PH3.1). A Kawase pass: four
// bilinear taps on the diagonals, each a 2 × 2 average, so a few passes at quarter size make a
// wide soft halo for very little work, the cheap blur Arm recommends for phones.
in vec2 vUV;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec2 uTexel;    // 1 / the texture's size, px
uniform float uOffset;  // how far out this pass reaches, px (pass k: k + 0.5, times the spread)

void main() {
  vec2 o = uTexel * uOffset;
  vec4 c = texture(uTexture, vUV + vec2(-o.x, -o.y));
  c += texture(uTexture, vUV + vec2(o.x, -o.y));
  c += texture(uTexture, vUV + vec2(-o.x, o.y));
  c += texture(uTexture, vUV + o);
  finalColor = c * 0.25;
}
