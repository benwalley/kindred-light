// Screenshots of the built game in a phone-sized browser, portrait and landscape (and, with
// ?debug, the tuning panel open), so a dev session can check what the screen looks like
// (development aid, not a test).
//
// Usage: npm run screenshot -- [query] [outDir] [only]
//   query   URL query string, default "?debug"
//   outDir  where PNGs go, default test-results/screenshots (git-ignored)
//   only    "fx" for just the render passes' shots (the sky, PH3.2, the PH3.1 passes and the
//           PH3.3 quality tiers); "gloom" for just the Gloom planets' (PH5.2); "fight" for
//           just a swarm coming and the fight (PH5.3)
//
// Serves dist/ with Vite's preview server on a free port, so nothing else needs to be running.
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const query = process.argv[2] ?? '?debug';
const outDir = resolve(process.argv[3] ?? 'test-results/screenshots');
const only = process.argv[4] ?? '';
const PHONE = { width: 390, height: 844 };

await mkdir(outDir, { recursive: true });
const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'silent' });
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('Preview server did not report a URL');
/** The build's base path, which keys the tuning panel's saved edits (src/debug/tuning-overrides.ts). */
const base = process.env['BASE_PATH'] ?? '/';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: PHONE,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));

  // Every shot is drawn at T3, the full look, whatever the machine's frame times (PH3.3): the
  // quality tier is held unless a shot sets its own (the tier shots below).
  const tuningKey = `kindred-light:debug:tuning${base === '/' ? '' : `@${base}`}`;
  await page.addInitScript((k) => {
    const saved = JSON.parse(window.localStorage.getItem(k) ?? '{}');
    if (!('quality.force' in saved))
      window.localStorage.setItem(k, JSON.stringify({ 'quality.force': 3, ...saved }));
  }, tuningKey);

  await page.goto(new URL(query, url).href);
  await page.waitForSelector('html[data-boot]');
  const boot = await page.locator('html').getAttribute('data-boot');
  // Gloom planets (PH5.2, UI-023, UI-025): Jump to a Gloom planet, its smoke and ring of shades
  // close up and zoomed out; then Thin the Gloom, the smoke thin over its one shade.
  const gloomShots = async () => {
    if ((await page.locator('.kl-tune-button').count()) === 0) return;
    await page.reload();
    await page.waitForSelector('html[data-boot]');
    await page.setViewportSize(PHONE);
    await page.mouse.move(195, 420);
    const zoomTo = async (target) => {
      for (let i = 0; i < 30; i++) {
        const zoomNow = await page.evaluate(() => window.klDebug?.zoom() ?? 1);
        if (Math.abs(Math.log(zoomNow / target)) < 0.02) break;
        const px = Math.log(zoomNow / target) / 0.0015;
        await page.mouse.wheel(0, Math.max(-240, Math.min(240, px)));
        await page.waitForTimeout(40);
      }
    };
    const panel = async (action) => {
      await page.locator('.kl-tune-button').click();
      await page.locator(`[data-action="${action}"]`).click();
      await page.getByRole('button', { name: 'Close' }).click();
    };
    await panel('gloom');
    await zoomTo(1.2);
    await page.waitForTimeout(1500);
    for (const [name, zoom] of [
      ['gloom', 1.2],
      ['gloom-out', 0.4],
    ]) {
      await zoomTo(zoom);
      await page.waitForTimeout(600);
      const f = resolve(outDir, `portrait-${name}.png`);
      await page.screenshot({ path: f });
      console.log(f);
    }
    await zoomTo(1.2);
    await panel('thin-gloom');
    await page.waitForTimeout(1200);
    const thin = resolve(outDir, 'portrait-gloom-thin.png');
    await page.screenshot({ path: thin });
    console.log(thin);
  };
  if (only === 'gloom') await gloomShots();

  // The fight (PH5.3, UI-023, UI-024): beside a Gloom planet, Send a swarm; the shades come and
  // lock onto your sparks, ribbon beams meeting in knots, and go out in bursts.
  const fightShots = async () => {
    if ((await page.locator('.kl-tune-button').count()) === 0) return;
    await page.reload();
    await page.waitForSelector('html[data-boot]');
    await page.setViewportSize(PHONE);
    await page.mouse.move(195, 420);
    const panel = async (action) => {
      await page.locator('.kl-tune-button').click();
      await page.locator(`[data-action="${action}"]`).click();
      await page.getByRole('button', { name: 'Close' }).click();
    };
    await panel('gloom');
    await page.waitForTimeout(800);
    await panel('swarm');
    for (const [name, wait] of [
      ['fight-coming', 900],
      ['fight', 2600],
      ['fight-later', 3000],
    ]) {
      await page.waitForTimeout(wait);
      const f = resolve(outDir, `portrait-${name}.png`);
      await page.screenshot({ path: f });
      console.log(f, JSON.stringify(await page.evaluate(() => window.klDebug?.fight())));
    }
  };
  if (only === 'fight') await fightShots();

  if (only !== 'fx' && only !== 'gloom' && only !== 'fight') {
    const shots = [
      ['portrait', PHONE],
      ['landscape', { width: PHONE.height, height: PHONE.width }],
    ];
    for (const [name, size] of shots) {
      await page.setViewportSize(size);
      await page.waitForTimeout(250);
      const file = resolve(outDir, `${name}.png`);
      await page.screenshot({ path: file });
      console.log(file);
    }

    // Light (PH2.1, UI-011 Shrink): with ?debug, the panel's Hit near you, at the start zoom, then
    // Heal so the later shots show a full flock.
    if ((await page.locator('.kl-tune-button').count()) > 0) {
      await page.setViewportSize(PHONE);
      await page.locator('.kl-tune-button').click();
      await page.locator('[data-action="hit"]').click();
      await page.locator('[data-action="hit"]').click();
      await page.getByRole('button', { name: 'Close' }).click();
      // PH2.2 (DEC-0089): the sparks emptied at its centre go out, swelling amber and fading.
      await page.waitForTimeout(250);
      const out = resolve(outDir, 'portrait-spark-out.png');
      await page.screenshot({ path: out });
      console.log(out);
      await page.waitForTimeout(550);
      const file = resolve(outDir, 'portrait-light-hit.png');
      await page.screenshot({ path: file });
      console.log(file);
      // PH2.4 (UI-013, DEC-0094): hurt sparks heal in home's light once it is settled (PH4.4,
      // DEC-0122); a new game's home is not, so this shot shows them dimmed.
      await page.waitForTimeout(1500);
      const healing = resolve(outDir, 'portrait-healing.png');
      await page.screenshot({ path: healing });
      console.log(healing);
      await page.locator('.kl-tune-button').click();
      await page.locator('[data-action="heal"]').click();
      await page.getByRole('button', { name: 'Close' }).click();
      // PH2.3 (UI-012, DEC-0093): Leave some behind. At rest your flock takes them back once
      // their `group.scatterWait` (1 s) is up, each with a glint where it was found.
      await page.locator('.kl-tune-button').click();
      await page.locator('[data-action="leave"]').click();
      await page.getByRole('button', { name: 'Close' }).click();
      await page.waitForTimeout(1150);
      const found = resolve(outDir, 'portrait-found.png');
      await page.screenshot({ path: found });
      console.log(found);
    }

    // Lead (PH1.7): flying after two pushes (heading line, speed ring), then mid-swipe (thread,
    // push arrow), in portrait. Then Send (PH1.9).
    await page.setViewportSize(PHONE);
    await page.waitForTimeout(250);
    for (const [dx, dy] of [
      [200, -60],
      [160, 120],
    ]) {
      await page.mouse.move(195, 500);
      await page.mouse.down();
      await page.mouse.move(195 + dx, 500 + dy, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(400);
    let file = resolve(outDir, 'portrait-flying.png');
    await page.screenshot({ path: file });
    console.log(file);
    await page.mouse.move(120, 600);
    await page.mouse.down();
    await page.mouse.move(60, 470, { steps: 6 });
    await page.waitForTimeout(300);
    file = resolve(outDir, 'portrait-swiping.png');
    await page.screenshot({ path: file });
    console.log(file);
    await page.mouse.up();

    // Play starts close in (DEC-0080); the Send shots tap groups as laid out at zoom 1, so zoom
    // out to it with the wheel (src/input/gesture.ts: zoom × e^(-0.0015 per wheel px)).
    const zoomNow = await page.evaluate(() => window.klDebug?.zoom() ?? 1);
    if (zoomNow !== 1) {
      await page.mouse.move(195, 420);
      await page.mouse.wheel(0, Math.log(zoomNow) / 0.0015);
    }

    // Send (PH1.9): just after a double tap switches (ripple, label, corners), then sent by a hold across
    // the screen (destination line and marker), then dragged away so the edge arrow shows.
    await page.waitForTimeout(800);
    await page.mouse.click(195, 420);
    await page.waitForTimeout(80);
    await page.mouse.click(195, 420);
    await page.waitForTimeout(250);
    file = resolve(outDir, 'portrait-send-switch.png');
    await page.screenshot({ path: file });
    console.log(file);
    await page.waitForTimeout(1500);
    // A hold sends the selected group, yours (DEC-0072).
    await page.mouse.move(90, 250);
    await page.mouse.down();
    await page.waitForTimeout(300);
    await page.mouse.up();
    await page.waitForTimeout(1200);
    file = resolve(outDir, 'portrait-send.png');
    await page.screenshot({ path: file });
    console.log(file);

    // Groups you manage (PH1.12, UI-007): the split card on your group, the new group selected
    // with its marker, a hold's toast with lines to the finger, the chooser, and the info popup.
    const shot = async (name) => {
      const f = resolve(outDir, name);
      await page.screenshot({ path: f });
      console.log(f);
    };
    if (await page.evaluate(() => 'klDebug' in window)) {
      await page.waitForTimeout(2500);
      const split = page.getByRole('button', { name: 'Split the selected group' });
      if (await split.isVisible()) {
        await split.click();
        await page.waitForTimeout(400);
        await shot('portrait-send-split.png');
        await page.getByRole('button', { name: 'Split', exact: true }).click();
        await page.waitForTimeout(2500);
        await shot('portrait-send-group.png');
        const you = await page.evaluate(() => {
          const d = window.klDebug;
          const g = d.groups()[0];
          return d.toScreen(g.cx, g.cy);
        });
        await page.mouse.click(you.x, you.y);
        await page.waitForTimeout(300);
        await page.mouse.move(300, 250);
        await page.mouse.down();
        await page.waitForTimeout(600);
        await shot('portrait-send-hold.png');
        await page.waitForTimeout(900);
        await page.mouse.up();
        await page.waitForTimeout(200);
        await shot('portrait-send-chooser.png');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await page.mouse.click(40, 800);
        await page.waitForTimeout(400);
        const g = await page.evaluate(() => {
          const d = window.klDebug;
          const x = d.groups().find((x) => x.id !== 0);
          return x ? d.toScreen(x.cx, x.cy) : null;
        });
        if (g) {
          await page.mouse.click(g.x, g.y);
          await page.waitForTimeout(300);
          await page.getByRole('button', { name: 'Info about the selected group' }).click();
          await page.waitForTimeout(300);
          await shot('portrait-send-info.png');
          await page.getByRole('button', { name: 'Close info' }).click();
        }
        // Markers show in Lead too (DEC-0074); then back to Send for the shots below.
        const dbl = async () => {
          await page.mouse.click(40, 800);
          await page.waitForTimeout(60);
          await page.mouse.click(40, 800);
        };
        await dbl();
        await page.waitForTimeout(1200);
        await shot('portrait-lead-markers.png');
        await dbl();
        await page.waitForTimeout(800);
      }
    }
    await page.mouse.move(100, 700);
    await page.mouse.down();
    await page.mouse.move(380, 300, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    file = resolve(outDir, 'portrait-send-arrow.png');
    await page.screenshot({ path: file });
    console.log(file);

    // Planets (PH1.10): zoomed out over the field (pull halos, outlines), then back in.
    await page.mouse.move(195, 420);
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 240);
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(300);
    file = resolve(outDir, 'portrait-planets.png');
    await page.screenshot({ path: file });
    console.log(file);
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, -240);
      await page.waitForTimeout(40);
    }

    // The stream (PH1.11): back to Lead, three full pushes the same way, then long enough for
    // the heavy engine (DEC-0046) to reach top speed and the flock to stream behind (FLK-60),
    // then a push across the travel, which bends the stream.
    await page.mouse.click(195, 420);
    await page.waitForTimeout(80);
    await page.mouse.click(195, 420);
    await page.waitForTimeout(400);
    for (let i = 0; i < 3; i++) {
      await page.mouse.move(195, 700);
      await page.mouse.down();
      await page.mouse.move(195, 450, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(12000);
    file = resolve(outDir, 'portrait-stream.png');
    await page.screenshot({ path: file });
    console.log(file);
    await page.mouse.move(100, 500);
    await page.mouse.down();
    await page.mouse.move(300, 500, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(1500);
    file = resolve(outDir, 'portrait-stream-bend.png');
    await page.screenshot({ path: file });
    console.log(file);

    // With ?debug, also capture the tuning panel open (PH0.3).
    const tune = page.locator('.kl-tune-button');
    if ((await tune.count()) > 0) {
      await page.setViewportSize(PHONE);
      await tune.click();
      await page.waitForTimeout(250);
      const file = resolve(outDir, 'portrait-tuning.png');
      await page.screenshot({ path: file });
      console.log(file);
    }

    // The hearth (PH2.4, UI-013 Glow): a fresh page with the hearth tuned in beside the start,
    // after a hit, so it heals the flock (Glimmer), zoomed out to 1 to show it.
    if ((await page.locator('.kl-tune-button').count()) > 0) {
      const key = `kindred-light:debug:tuning${base === '/' ? '' : `@${base}`}`;
      const near = { 'field.hearthX': 0, 'field.hearthY': -260, 'heal.hearthReach': 320 };
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(near)]);
      await page.reload();
      await page.waitForSelector('html[data-boot]');
      await page.setViewportSize(PHONE);
      await page.locator('.kl-tune-button').click();
      await page.locator('[data-action="hit"]').click();
      await page.getByRole('button', { name: 'Close' }).click();
      await page.waitForTimeout(300);
      await page.mouse.move(195, 420);
      for (let i = 0; i < 20; i++) {
        const zoomNow = await page.evaluate(() => window.klDebug?.zoom() ?? 1);
        if (zoomNow <= 1.02) break;
        await page.mouse.wheel(0, Math.min(240, Math.log(zoomNow) / 0.0015));
        await page.waitForTimeout(40);
      }
      await page.waitForTimeout(1500);
      const hearth = resolve(outDir, 'portrait-hearth.png');
      await page.screenshot({ path: hearth });
      console.log(hearth);
      await page.evaluate((k) => localStorage.removeItem(k), key);
    }

    // Loose light (PH2.5, UI-014 Ember, Absorb, Halo): a fresh page with drifts tuned in round the
    // start, zoomed out to 1; then a few swipes fly the flock through them, and the sparks
    // take in their light (DEC-0132).
    if ((await page.locator('.kl-tune-button').count()) > 0) {
      const key = `kindred-light:debug:tuning${base === '/' ? '' : `@${base}`}`;
      const near = {
        'motes.clearStart': 0,
        'motes.tileSize': 400,
        'motes.driftChance': 1,
        'motes.driftRadius': 90,
      };
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(near)]);
      await page.reload();
      await page.waitForSelector('html[data-boot]');
      await page.setViewportSize(PHONE);
      await page.mouse.move(195, 420);
      for (let i = 0; i < 20; i++) {
        const zoomNow = await page.evaluate(() => window.klDebug?.zoom() ?? 1);
        if (zoomNow <= 1.02) break;
        await page.mouse.wheel(0, Math.min(240, Math.log(zoomNow) / 0.0015));
        await page.waitForTimeout(40);
      }
      await page.waitForTimeout(800);
      const motes = resolve(outDir, 'portrait-motes.png');
      await page.screenshot({ path: motes });
      console.log(motes);
      for (let i = 0; i < 40; i++) {
        await page.mouse.move(150, 500);
        await page.mouse.down();
        await page.mouse.move(250, 380, { steps: 4 });
        await page.mouse.up();
        await page.waitForTimeout(60);
      }
      await page.waitForTimeout(5000);
      const gathered = resolve(outDir, 'portrait-motes-gathered.png');
      await page.screenshot({ path: gathered });
      console.log(gathered);
      await page.evaluate((k) => localStorage.removeItem(k), key);
    }

    // Beacons and the dark (PH4.3, UI-017 rev 3): zoomed out at home, the dark round what you
    // have seen; then Jump to a beacon, the sparks feeding it from their own light (DEC-0132;
    // its cost tuned down so one full flock lights it), the moment as it lights, and after.
    if ((await page.locator('.kl-tune-button').count()) > 0) {
      const key = `kindred-light:debug:tuning${base === '/' ? '' : `@${base}`}`;
      await page.evaluate(
        ([k, v]) => localStorage.setItem(k, v),
        [key, JSON.stringify({ 'beacons.cost': 400 })],
      );
      await page.reload();
      await page.waitForSelector('html[data-boot]');
      await page.setViewportSize(PHONE);
      await page.mouse.move(195, 420);
      const zoomTo = async (target) => {
        for (let i = 0; i < 30; i++) {
          const zoomNow = await page.evaluate(() => window.klDebug?.zoom() ?? 1);
          if (zoomNow <= target * 1.02) break;
          await page.mouse.wheel(0, Math.min(240, Math.log(zoomNow / target) / 0.0015));
          await page.waitForTimeout(40);
        }
      };
      await zoomTo(0.22);
      await page.waitForTimeout(1500);
      const dark = resolve(outDir, 'portrait-dark.png');
      await page.screenshot({ path: dark });
      console.log(dark);
      const panel = async (action) => {
        await page.locator('.kl-tune-button').click();
        await page.locator(`[data-action="${action}"]`).click();
        await page.getByRole('button', { name: 'Close' }).click();
      };
      await panel('beacon');
      await zoomTo(1);
      await page.waitForTimeout(1200);
      const feeding = resolve(outDir, 'portrait-beacon-feeding.png');
      await page.screenshot({ path: feeding });
      console.log(feeding);
      await page.waitForTimeout(3500);
      const moment = resolve(outDir, 'portrait-beacon-moment.png');
      await page.screenshot({ path: moment });
      console.log(moment);
      await page.waitForTimeout(6000);
      const lit = resolve(outDir, 'portrait-beacon-lit.png');
      await page.screenshot({ path: lit });
      console.log(lit);
      await zoomTo(0.22);
      await page.waitForTimeout(1500);
      const map = resolve(outDir, 'portrait-beacon-map.png');
      await page.screenshot({ path: map });
      console.log(map);
      await page.evaluate((k) => localStorage.removeItem(k), key);
    }

    await gloomShots();
  }

  // The render passes: the sky (PH3.2, UI-015 rev 7, on by default) in each style, off, and
  // zoomed in and out; then the PH3.1 passes (DEC-0100, each off by default) one at a time and
  // all together; then the quality tiers below T3 (PH3.3). Each is a fresh page flown for a moment at its zoom, so trails and the light
  // map show.
  if (only !== 'gloom' && (await page.locator('.kl-tune-button').count()) > 0) {
    const key = `kindred-light:debug:tuning${base === '/' ? '' : `@${base}`}`;
    const passes = [
      ['sky', {}, 1.5],
      ['sky-in', {}, 4.4],
      ['sky-out', {}, 0.3],
      ['sky-violet', { 'fx.style': 1 }, 1.5],
      ['sky-plain', { 'fx.style': 2 }, 1.5],
      ['off', { 'fx.sky': 0 }, 1.5],
      ['off-out', { 'fx.sky': 0 }, 0.3],
      ['light', { 'fx.lightMap': 1 }, 1.5],
      ['trails', { 'fx.trails': 1 }, 1.5],
      ['bloom', { 'fx.bloom': 1 }, 1.5],
      ['all', { 'fx.lightMap': 1, 'fx.trails': 1, 'fx.bloom': 1 }, 1.5],
      // The quality tiers (PH3.3, DEC-0104): T3 is `sky`; each lower tier held by the panel.
      ['tier-2', { 'quality.force': 2 }, 1.5],
      ['tier-1', { 'quality.force': 1 }, 1.5],
      ['tier-0', { 'quality.force': 0 }, 1.5],
    ];
    for (const [name, values, zoom] of passes) {
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(values)]);
      await page.reload();
      await page.waitForSelector('html[data-boot]');
      await page.setViewportSize(PHONE);
      await page.mouse.move(195, 420);
      for (let i = 0; i < 30; i++) {
        const zoomNow = await page.evaluate(() => window.klDebug?.zoom() ?? 1);
        if (Math.abs(Math.log(zoomNow / zoom)) < 0.02) break;
        const px = Math.log(zoomNow / zoom) / 0.0015;
        await page.mouse.wheel(0, Math.max(-240, Math.min(240, px)));
        await page.waitForTimeout(40);
      }
      for (let i = 0; i < 30; i++) {
        await page.mouse.move(150, 500);
        await page.mouse.down();
        await page.mouse.move(250, 380, { steps: 4 });
        await page.mouse.up();
        await page.waitForTimeout(50);
      }
      await page.waitForTimeout(1500);
      const f = resolve(outDir, `portrait-fx-${name}.png`);
      await page.screenshot({ path: f });
      console.log(f);
    }
    await page.evaluate((k) => localStorage.removeItem(k), key);
  }

  console.log(`boot: ${boot}`);
  if (errors.length > 0) console.log(`page errors:\n  ${errors.join('\n  ')}`);
} finally {
  await browser.close();
  await new Promise((done) => server.httpServer.close(done));
}
