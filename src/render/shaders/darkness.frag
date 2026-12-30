// VIS-03, WLD-14, WLD-15, UI-020: the dark where you have never been (PH4.3, mockup UI-017 rev 3, DEC-0114 to
// DEC-0118). uSeen is a window of the map of where you have been round the camera (r: 0 never
// seen, 0.5 the edge of sight, 1 well inside); uSrc are the bright circles this frame (round your
// groups, your planet and lit beacons, xy from the camera, z the reach, world px). Where you have
// been is as bright as where you are (DEC-0116), so the light is the brightest of the two, and the
// edge is a slowly drifting cloud (DEC-0115). Drawn as black over the world with alpha 1 - light.
precision highp float;

in vec2 vUV;
out vec4 finalColor;

uniform sampler2D uSeen;
uniform sampler2D uNoise;   // a tile of smooth noise (sky-textures.ts)
uniform vec2 uSize;         // the screen, CSS px
uniform float uZoom;        // screen px per world px
uniform vec2 uWin;          // the camera less the window's corner, world px
uniform float uWinPx;       // the window's size, world px
uniform float uRamp;        // world px from the edge of sight to fully in, in uSeen
uniform vec2 uNoiseAt;      // the camera, wrapped to one noise tile, world px
uniform float uNoiseTile;   // world px per noise tile
uniform vec4 uSrc[32];
uniform float uSrcN;
uniform float uDark;        // how bright never-seen space is, 0 black
uniform float uEdgeW;       // how wide and ragged the cloud edge is
uniform float uTime;        // seconds, for the drift (stopped with reduced motion)
uniform float uLift;        // on the map: how much the ground you have seen is tinted blue (PH4.6)

// The cloud pushes the edge in and out, fading out from 0.8 (about 300 px inside the edge) so
// everything 512 px or more inside is always fully lit: darkness.ts skips the pass then.
float edgeOf(float v, float n, float halfW) {
  return smoothstep(0.5 - halfW, 0.5 + halfW, v + n * (1.0 - smoothstep(0.8, 1.0, v)));
}

void main() {
  vec2 rel = (vUV * uSize - 0.5 * uSize) / uZoom;
  float perPx = 0.5 / uRamp;
  vec2 p = (rel + uNoiseAt) / uNoiseTile;
  float a = texture(uNoise, p).r;
  float b = texture(uNoise, p * 2.7 + vec2(0.37, 0.71) + vec2(uTime * 0.004, -uTime * 0.003)).g;
  float n = (a * 0.6 + b * 0.4 - 0.5) * 1.1 * uEdgeW;
  float halfW = clamp(perPx * (30.0 * uEdgeW + 3.0 / uZoom), 0.002, 0.49);
  float seen = texture(uSeen, (rel + uWin) / uWinPx).r;
  float lit = edgeOf(seen, n, halfW);
  for (int i = 0; i < 32; i++) {
    if (float(i) >= uSrcN) break;
    vec4 s = uSrc[i];
    float v = 0.5 + (s.z - length(rel - s.xy)) * perPx;
    lit = max(lit, edgeOf(v, n, halfW));
  }
  float alpha = 1.0 - max(uDark, lit);
  // Premultiplied: the dark is black at `alpha`; the lift a faint blue where you have been.
  float k = uLift * lit;
  finalColor = vec4(vec3(0.54, 0.64, 1.0) * k, min(1.0, alpha + k));
}
