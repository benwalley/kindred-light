import { Container, Graphics, Text } from 'pixi.js';
import type { Display } from '../render/display';
import type { DisplaySize } from '../render/display-size';

/**
 * A developer-only test pattern for checking the canvas on a phone (PH0.2): the edge frame
 * should touch every screen edge, the circle should be round in both orientations, grid lines
 * should look crisp, and the label shows the size and resolution actually in use.
 */
export function addDisplayCheck(display: Display): () => void {
  const layer = new Container({ label: 'debug:display-check' });
  const lines = new Graphics();
  const label = new Text({
    text: '',
    style: {
      fill: 0xcfe8ff,
      fontFamily: 'ui-monospace, Menlo, monospace',
      fontSize: 13,
      lineHeight: 19,
      align: 'center',
    },
  });
  label.anchor.set(0.5, 0);
  layer.addChild(lines, label);
  display.stage.addChild(layer);

  const draw = (size: DisplaySize): void => {
    const { cssWidth: w, cssHeight: h } = size;
    const corner = 28;
    lines.clear();

    const deviceRatio = window.devicePixelRatio;
    label.text = [
      'PH0.2 display check',
      `${w} × ${h} CSS px`,
      `drawing at ${formatRatio(size.resolution)} (device ${formatRatio(deviceRatio)})`,
      `canvas ${size.pixelWidth} × ${size.pixelHeight} px`,
      `renderer ${display.renderer.name}`,
    ].join('\n');

    // The circle and label are centred together; the circle shrinks so both fit on short
    // (landscape) screens.
    const gap = 20;
    const margin = 24;
    const radius = Math.max(
      8,
      Math.min(Math.min(w, h) * 0.3, (h - label.height - gap - margin * 2) / 2),
    );
    const top = (h - (radius * 2 + gap + label.height)) / 2;
    const cx = w / 2;
    const cy = top + radius;

    // Faint 50 px grid, on half pixels so one-pixel lines stay sharp.
    for (let x = 50; x < w; x += 50) lines.moveTo(x + 0.5, 0).lineTo(x + 0.5, h);
    for (let y = 50; y < h; y += 50) lines.moveTo(0, y + 0.5).lineTo(w, y + 0.5);
    lines.stroke({ width: 1, color: 0x1d2a3a });

    // Edge frame and corner marks: these should sit exactly on the screen edges.
    lines.rect(0.5, 0.5, w - 1, h - 1).stroke({ width: 1, color: 0x4fa3ff });
    lines
      .moveTo(0, corner)
      .lineTo(0, 0)
      .lineTo(corner, 0)
      .moveTo(w - corner, 0)
      .lineTo(w, 0)
      .lineTo(w, corner)
      .moveTo(w, h - corner)
      .lineTo(w, h)
      .lineTo(w - corner, h)
      .moveTo(corner, h)
      .lineTo(0, h)
      .lineTo(0, h - corner)
      .stroke({ width: 6, color: 0xffd36b });

    // A circle with a crosshair: a stretched canvas would show an oval.
    lines.circle(cx, cy, radius).stroke({ width: 2, color: 0xffd36b });
    lines
      .moveTo(cx - 12, cy)
      .lineTo(cx + 12, cy)
      .moveTo(cx, cy - 12)
      .lineTo(cx, cy + 12);
    lines.stroke({ width: 1, color: 0xffd36b });

    label.position.set(cx, cy + radius + gap);
  };

  draw(display.size);
  const unsubscribe = display.onResize(draw);
  return () => {
    unsubscribe();
    layer.destroy({ children: true });
  };
}

function formatRatio(ratio: number): string {
  return `${Number(ratio.toFixed(2))}×`;
}
