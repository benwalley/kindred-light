import { describe, expect, it } from 'vitest';
import { createTuning, tuningSpec } from '../../src/config/tuning';
import {
  applyTuningValues,
  changedTuningValues,
  findTuningSpec,
  getTuningValue,
  listTuningEntries,
  setTuningValue,
} from '../../src/config/tuning-paths';
import { loadTuningOverrides, saveTuningOverrides } from '../../src/debug/tuning-overrides';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

describe('STD-02: tuning file', () => {
  const entries = listTuningEntries();

  it('lists every value with its dotted path', () => {
    expect(entries.map((e) => e.path)).toEqual([
      'sim.hz',
      'sim.maxStepsPerFrame',
      'time.slowFactor',
      'time.slowEase',
      'lead.kick',
      'lead.brake',
      'lead.acceleration',
      'lead.topSpeed',
      'lead.drag',
      'lead.orbitReach',
      'lead.orbitAltitude',
      'lead.orbitResponse',
      'lead.orbitThrust',
      'lead.orbitCatch',
      'lead.orbitRelease',
      'lead.headingHorizon',
      'send.holdSend',
      'send.holdChoose',
      'send.stopTapGap',
      'send.safeSpeed',
      'send.response',
      'send.arriveGain',
      'send.arriveRadius',
      'send.leaderMargin',
      'send.followMargin',
      'send.passMargin',
      'send.planetClearance',
      'follow.behind',
      'follow.radius',
      'follow.radiusPerSpark',
      'follow.spin',
      'follow.gain',
      'follow.matchLeader',
      'follow.response',
      'follow.speedOverTop',
      'follow.speedExtra',
      'follow.planetGap',
      'avoid.agility',
      'avoid.lookAhead',
      'avoid.lookTime',
      'avoid.lookMin',
      'avoid.clearance',
      'avoid.brake',
      'avoid.urgency',
      'avoid.minSpeed',
      'avoid.model',
      'avoid.flowBand',
      'avoid.flowTime',
      'avoid.flowResponse',
      'avoid.spread',
      'rock.pull',
      'rock.pullScale',
      'rock.pullRadius',
      'rock.pullSizeExponent',
      'rock.pullRange',
      'rock.contactMargin',
      'rock.bounce',
      'rock.contactKeep',
      'field.tileSize',
      'field.firstChance',
      'field.secondChance',
      'field.minRadius',
      'field.radiusRange',
      'field.gap',
      'field.clearStart',
      'field.startPlanetX',
      'field.startPlanetY',
      'field.startPlanetRadius',
      'field.startPlanetGap',
      'field.layout',
      'field.screen',
      'field.band',
      'field.homeClear',
      'field.spacing',
      'field.outerSpacing',
      'field.planetChance',
      'field.cellInset',
      'field.ring1MinRadius',
      'field.ring1RadiusRange',
      'field.ring2MinRadius',
      'field.ring2RadiusRange',
      'field.ring3MinRadius',
      'field.ring3RadiusRange',
      'field.groupChance',
      'field.groupPairChance',
      'field.companionSize',
      'field.companionSizeRange',
      'field.companionGap',
      'field.companionGapRange',
      'field.outerGap',
      'field.rockFieldChance',
      'field.rockFieldRadius',
      'field.rockFieldRadiusRange',
      'field.rockFieldMinRocks',
      'field.rockFieldRocksRange',
      'field.rockMinRadius',
      'field.rockRadiusRange',
      'field.rockGrowRing2',
      'field.rockGrowRing3',
      'field.rockGap',
      'field.rockFieldClear',
      'impact.soft',
      'impact.hard',
      'impact.lossPerOverspeed',
      'impact.model',
      'heal.homeRate',
      'heal.cap',
      'heal.beaconRate',
      'heal.model',
      'light.limit',
      'light.keep',
      'light.shrinkTo',
      'light.dimTo',
      'light.showEase',
      'motes.tileSize',
      'motes.driftChance',
      'motes.driftSize',
      'motes.driftRadius',
      'motes.loneChance',
      'motes.clearStart',
      'motes.rockGap',
      'motes.wander',
      'motes.wanderPace',
      'motes.reach',
      'motes.worth',
      'beacons.spacing',
      'beacons.clear',
      'beacons.cost',
      'beacons.firstFill',
      'beacons.rate',
      'beacons.reach',
      'beacons.stopSpeed',
      'beacons.radius',
      'wave.zoomOut',
      'wave.time',
      'wave.burst',
      'wave.fade',
      'wave.trail',
      'wave.hold',
      'wave.back',
      'home.need',
      'home.settleTime',
      'home.holds',
      'home.every',
      'home.firstBud',
      'home.budTime',
      'home.landSpeed',
      'home.landMin',
      'home.landMax',
      'home.ringGap',
      'home.ringTurn',
      'home.takeOffSpeed',
      'home.orbitReach',
      'home.joinReach',
      'home.newGap',
      'crystals.spacing',
      'crystals.clear',
      'crystals.rocksMin',
      'crystals.rocksMax',
      'crystals.spread',
      'crystals.size',
      'crystals.sizeGrow',
      'crystals.holdChance',
      'crystals.perRock',
      'crystals.mineTime',
      'crystals.reach',
      'crystals.leadReach',
      'crystals.waitTime',
      'crystals.landSpeed',
      'crystals.landMax',
      'crystals.peckReach',
      'crystals.peckTime',
      'crystals.takeOffSpeed',
      'crystals.first',
      'crystals.farther',
      'crystals.holdsFirst',
      'crystals.budsFirst',
      'gloom.homeClear',
      'gloom.chance1',
      'gloom.chance2',
      'gloom.chance3',
      'gloom.farFrom',
      'gloom.farChance',
      'gloom.chanceMax',
      'gloom.shades1',
      'gloom.shades2',
      'gloom.shades3',
      'gloom.light1',
      'gloom.light2',
      'gloom.light3',
      'gloom.farGrow',
      'gloom.heldChance',
      'gloom.held',
      'gloom.refill',
      'gloom.fullCover',
      'gloom.thinnest',
      'gloom.debugReach',
      'gloom.drain',
      'gloom.worth',
      'gloom.reach',
      'gloom.breakAt',
      'gloom.gang',
      'gloom.duel',
      'gloom.shadeSpeed',
      'gloom.shadeSpring',
      'gloom.shadeDamp',
      'gloom.swarmEvery',
      'gloom.swarmReach',
      'gloom.swarmChance',
      'gloom.stayGrow',
      'gloom.swarmChanceMax',
      'gloom.stayNear',
      'gloom.swarmShare',
      'gloom.swarmMin',
      'gloom.swarmMax',
      'gloom.swarmCap',
      'gloom.swarmEach',
      'gloom.giveUp',
      'gloom.leash',
      'gloom.alert',
      'gloom.post',
      'gloom.heldDim',
      'gloom.heldBrighten',
      'gloom.giveReach',
      'gloom.giveKeep',
      'gloom.giveWorth',
      'gloom.raidReach',
      'gloom.raidChance',
      'gloom.spreadChance',
      'gloom.spreadReach',
      'gloom.raidShare',
      'gloom.raidMax',
      'gloom.raidCap',
      'gloom.raidSpeed',
      'gloom.raidSlow',
      'gloom.raidAccel',
      'gloom.takeTime',
      'sight.reach',
      'sight.spread',
      'sight.homeLight',
      'sight.markEvery',
      'sight.dark',
      'sight.edge',
      'flock.maxSpeed',
      'flock.count',
      'flock.startRadius',
      'flock.startX',
      'flock.separationRadius',
      'flock.separation',
      'flock.shimmer',
      'flock.shimmerRateX',
      'flock.shimmerRateY',
      'flock.shimmerSpread',
      'flock.maxRelativeSpeed',
      'flock.surfaceFadeTime',
      'flock.model',
      'flock.cellSize',
      'murmur.k',
      'murmur.searchRings',
      'murmur.turnInertia',
      'murmur.alignment',
      'murmur.waveDamping',
      'murmur.noise',
      'murmur.selfSpeed',
      'murmur.cohesion',
      'murmur.separationRadius',
      'murmur.separation',
      'murmur.groupPull',
      'murmur.wobble',
      'murmur.response',
      'murmur.millSwirl',
      'murmur.millInward',
      'murmur.stateBlendTime',
      'murmur.maxAccel',
      'murmur.swipeKick',
      'murmur.swipeReach',
      'murmur.disturbKick',
      'murmur.disturbReach',
      'murmur.waves',
      'murmur.densityRadius',
      'orbit.radius',
      'orbit.radiusPerSpark',
      'orbit.groupsPerRoot',
      'orbit.pace',
      'orbit.spin',
      'orbit.tilt',
      'orbit.restSize',
      'orbit.pull',
      'orbit.response',
      'orbit.formSpeed',
      'orbit.formRate',
      'orbit.speedEase',
      'orbit.tail',
      'orbit.tailSpeed',
      'orbit.gap',
      'orbit.gapPerSpeed',
      'orbit.front',
      'orbit.frontPerSpeed',
      'orbit.frontSoft',
      'orbit.pushBack',
      'orbit.flare',
      'orbit.plumeFront',
      'orbit.plumeBack',
      'orbit.stretch',
      'orbit.slide',
      'orbit.slideRate',
      'orbit.swayFront',
      'orbit.swayBack',
      'orbit.swayRate',
      'orbit.pathStep',
      'orbit.planetGap',
      'drift.turbulence',
      'drift.scale',
      'drift.pace',
      'drift.calm',
      'drift.clump',
      'drift.response',
      'drift.maxAccel',
      'stream.formTime',
      'stream.breakTime',
      'stream.straightTurnRate',
      'stream.minSpeed',
      'stream.smoothing',
      'stream.turnSmoothing',
      'stream.lead',
      'stream.spacing',
      'stream.width',
      'stream.widthLoose',
      'stream.relativeSpeedScale',
      'stream.matchVelocity',
      'stream.separation',
      'stream.disturbed',
      'stream.bendBrightness',
      'group.gatherReach',
      'group.goSpread',
      'group.waitSpread',
      'group.splitGap',
      'group.leaveDistance',
      'group.waitBrake',
      'group.scatterWait',
      'input.swipeDeadZone',
      'input.swipeFullLength',
      'input.swipeFullSnap',
      'input.swipeMinStrength',
      'input.brakeHold',
      'input.doubleTapWindow',
      'input.doubleTapReach',
      'camera.zoomMin',
      'camera.zoomMax',
      'camera.zoomStart',
      'camera.ease',
      'camera.lockTime',
      'camera.flingFriction',
      'camera.flingMin',
      'camera.flingMax',
      'camera.flingStop',
      'camera.flingWindow',
      'map.on',
      'map.zoomMin',
      'map.from',
      'map.full',
      'map.marks',
      'map.markLight',
      'map.lift',
      'map.together',
      'map.fly',
      'map.backZoom',
      'map.showZoom',
      'fx.sky',
      'fx.style',
      'fx.skyBright',
      'fx.skyNebulae',
      'fx.skyGlow',
      'fx.skyColour',
      'fx.skyDust',
      'fx.skyHaze',
      'fx.skyTexture',
      'fx.skyTint',
      'fx.starBright',
      'fx.fineStars',
      'fx.starClouds',
      'fx.skyCrisp',
      'fx.skyGas',
      'fx.skyRims',
      'fx.skyCover',
      'fx.skyArea',
      'fx.skyHue',
      'fx.skyScale',
      'fx.skyBack',
      'fx.fineStarCount',
      'fx.fineStarSize',
      'fx.starCount',
      'fx.starSize',
      'fx.starBack',
      'fx.skyRes',
      'fx.skySteps',
      'fx.skyStrips',
      'fx.lightMap',
      'fx.lightRes',
      'fx.ambient',
      'fx.lightReach',
      'fx.lightSpark',
      'fx.lightMax',
      'fx.trails',
      'fx.trailSeconds',
      'fx.trailPoints',
      'fx.trailWidth',
      'fx.trailAlpha',
      'fx.trailMax',
      'fx.bloom',
      'fx.bloomRes',
      'fx.bloomPasses',
      'fx.bloomStrength',
      'fx.bloomSpread',
      'quality.force',
      'quality.model',
      'quality.fps',
      'quality.window',
      'quality.warmup',
      'quality.resume',
      'quality.settle',
      'quality.stallMs',
      'quality.slowOver',
      'quality.slowMin',
      'quality.lowPowerFps',
      'quality.dropShare',
      'quality.dropWindows',
      'quality.verifyWindows',
      'quality.helped',
      'quality.simBound',
      'quality.climbShare',
      'quality.climbAfter',
      'quality.waitMax',
      'quality.retryHours',
      'quality.fade',
      'quality.t2SkySteps',
      'quality.t1SkySteps',
      'quality.t1SkyRes',
      'quality.t1LightRes',
      'quality.t2BloomRes',
      'quality.t2BloomPasses',
      'quality.t2TrailSeconds',
      'quality.t2TrailPoints',
      'quality.t1TrailSeconds',
      'quality.t1TrailPoints',
      'quality.t0Glow',
    ]);
  });

  it.each(entries.map((e) => [e.path, e.spec] as const))(
    '%s: starting value sits inside a sensible range, with a unit, note and rule ID',
    (_path, spec) => {
      expect(spec.min).toBeLessThanOrEqual(spec.value);
      expect(spec.value).toBeLessThanOrEqual(spec.max);
      expect(spec.step).toBeGreaterThan(0);
      expect(spec.unit).not.toBe('');
      expect(spec.note).not.toBe('');
      expect(spec.ref).toMatch(/[A-Z]{2,4}-\d+/);
    },
  );

  it('starts from the documented values (tuning-reference.md)', () => {
    const tuning = createTuning();
    expect(tuning.sim.hz).toBe(120);
    // DEC-0076: 4 keeps real time down to 30 fps, so a slow frame can't snowball.
    expect(tuning.sim.maxStepsPerFrame).toBe(4);
    // PH1.7 (DEC-0038, UI-003 rev 2, the Fall prototype's swipe).
    expect(tuning.lead.topSpeed).toBe(420);
    // DEC-0080, DEC-0113: a swipe is a small kick; about 83 full swipes reach the top speed.
    expect(tuning.lead.kick).toBe(5.1);
    expect(tuning.lead.orbitRelease).toBe(2);
    // DEC-0082: hold a finger still to brake, at the heavy rocket's 60 px/s².
    expect(tuning.lead.brake).toBe(60);
    expect(tuning.input.brakeHold).toBe(0.25);
    // DEC-0046: time never slows, and the leader is a heavy rocket (Send's engine).
    expect(tuning.time.slowFactor).toBe(1);
    expect(tuning.lead.acceleration).toBe(60);
    expect(tuning.lead.drag).toBe(0); // DEC-0040
    expect(tuning.send.safeSpeed).toBe(75);
    expect(tuning.input.swipeDeadZone).toBe(16);
    expect(tuning.input.swipeFullLength).toBe(150);
    expect(tuning.camera.zoomMin).toBe(0.22);
    expect(tuning.camera.zoomMax).toBe(4.4); // DEC-0080, was 2.2
    expect(tuning.camera.zoomStart).toBe(4.4);
    // PH1.9 (UI-003 rev 2, DEC-0035).
    expect(tuning.input.doubleTapWindow).toBe(250);
    expect(tuning.send.response).toBe(4);
    expect(tuning.send.arriveGain).toBe(1.4);
    // PH4.2, DEC-0111 (UI-016 rev 2): the rings, very far apart, rock fields Some, groups Rare.
    expect(tuning.field.layout).toBe(1);
    expect(tuning.field.screen).toBe(1300);
    expect(tuning.field.spacing).toBe(3.6);
    expect(tuning.field.rockFieldChance).toBe(0.22);
    expect(tuning.field.groupChance).toBe(0.12);
    expect(tuning.field.homeClear).toBe(1.5);
  });

  it('SIM-04: the sim rate is fixed and cannot be edited live', () => {
    expect(tuningSpec.sim.hz.live).toBe(false);
    const tuning = createTuning();
    expect(setTuningValue(tuning, 'sim.hz', 60)).toBeUndefined();
    expect(tuning.sim.hz).toBe(120);
  });

  it('gives each game its own copy', () => {
    const a = createTuning();
    const b = createTuning();
    setTuningValue(a, 'time.slowFactor', 0.5);
    expect(b.time.slowFactor).toBe(1);
  });
});

describe('PH0.3: tuning by path', () => {
  it('reads and writes values, clamped to their range', () => {
    const tuning = createTuning();
    expect(getTuningValue(tuning, 'time.slowFactor')).toBe(1);
    expect(setTuningValue(tuning, 'time.slowFactor', 0.4)).toBe(0.4);
    expect(tuning.time.slowFactor).toBe(0.4);
    expect(setTuningValue(tuning, 'time.slowFactor', 7)).toBe(1);
    expect(setTuningValue(tuning, 'time.slowFactor', -1)).toBe(0.05);
  });

  it('ignores unknown paths, branches and invalid numbers', () => {
    const tuning = createTuning();
    for (const path of ['nope', 'sim', 'sim.nope', 'sim.hz.value', '', 'toString', '__proto__']) {
      expect(findTuningSpec(path)).toBeUndefined();
      expect(setTuningValue(tuning, path, 1)).toBeUndefined();
    }
    expect(setTuningValue(tuning, 'time.slowFactor', Number.NaN)).toBeUndefined();
    expect(getTuningValue(tuning, 'sim')).toBeUndefined();
    expect(tuning).toEqual(createTuning());
  });

  it('lists only values that differ from tuning.ts', () => {
    const tuning = createTuning();
    expect(changedTuningValues(tuning)).toEqual({});
    setTuningValue(tuning, 'sim.maxStepsPerFrame', 3);
    expect(changedTuningValues(tuning)).toEqual({ 'sim.maxStepsPerFrame': 3 });
  });

  it('applies a saved map, skipping anything it does not recognise', () => {
    const tuning = createTuning();
    const applied = applyTuningValues(tuning, {
      'time.slowFactor': 0.25,
      'sim.hz': 30,
      'gone.key': 3,
      'sim.maxStepsPerFrame': 'lots',
    });
    expect(applied).toEqual(['time.slowFactor']);
    expect(tuning.time.slowFactor).toBe(0.25);
    expect(tuning.sim.hz).toBe(120);
    expect(applyTuningValues(tuning, null)).toEqual([]);
    expect(applyTuningValues(tuning, 'x')).toEqual([]);
  });
});

describe('PH0.3: tuning panel edits are kept on the device', () => {
  it('saves changed values and loads them into a fresh game', () => {
    const storage = memoryStorage();
    const first = createTuning();
    setTuningValue(first, 'time.slowFactor', 0.25);
    saveTuningOverrides(first, storage);

    const second = createTuning();
    expect(loadTuningOverrides(second, storage)).toEqual(['time.slowFactor']);
    expect(second.time.slowFactor).toBe(0.25);
  });

  it('clears saved edits when everything is back to tuning.ts', () => {
    const storage = memoryStorage();
    const tuning = createTuning();
    setTuningValue(tuning, 'time.slowFactor', 0.25);
    saveTuningOverrides(tuning, storage);
    setTuningValue(tuning, 'time.slowFactor', 1);
    saveTuningOverrides(tuning, storage);
    expect(storage.length).toBe(0);
  });

  it('ignores corrupt saved data', () => {
    const storage = memoryStorage();
    storage.setItem('kindred-light:debug:tuning', '{not json');
    const tuning = createTuning();
    expect(loadTuningOverrides(tuning, storage)).toEqual([]);
    expect(tuning).toEqual(createTuning());
  });
});
