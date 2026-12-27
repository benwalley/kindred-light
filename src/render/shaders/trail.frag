// VIS-07: spark trails (rendering.md pass 6, PH3.1). The mesh's tint and alpha come in as
// uColor (premultiplied); the strip is brightest along its middle and fades to its edges.
in float vShade;
in float vSide;
out vec4 finalColor;

uniform vec4 uColor;

void main() {
  float edge = 1.0 - vSide * vSide;
  finalColor = uColor * (vShade * edge);
}
