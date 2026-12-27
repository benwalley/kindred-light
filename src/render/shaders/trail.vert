// VIS-07: spark trails, short fading ribbons (rendering.md pass 6, PH3.1). Each trail is a
// strip of quads built on the CPU in screen px (trail-geometry.ts); aShade fades it towards
// its tail and aSide runs -1 to 1 across it for a soft edge.
in vec2 aPosition;
in float aShade;
in float aSide;
out float vShade;
out float vSide;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vShade = aShade;
  vSide = aSide;
}
