import { describe, expect, it } from 'vitest';
import {
  EVENT_TYPE_LIMIT,
  EventBuffer,
  EventReader,
  EventType,
  eventTypeName,
  NO_ID,
} from '../../src/sim/events';

const push = (buffer: EventBuffer, type: number, value = 0, tick = 0) =>
  buffer.push(type, tick, NO_ID, NO_ID, value, 0);

function readAll(reader: EventReader): [string, number][] {
  const out: [string, number][] = [];
  reader.open();
  while (reader.next()) out.push([eventTypeName(reader.type), reader.value]);
  return out;
}

describe('PH0.4 event types (MOD-05)', () => {
  it('MOD-05: event types are append-only; renaming or removing one needs a decision', () => {
    // Add new types at the end of this list and of EventType. Never reorder or rename.
    expect(Object.keys(EventType)).toEqual([
      'GravityChanged',
      'GroupSplit',
      'GroupJoined',
      'AgitationWave',
      'Contact',
      'StrayArrived',
      'StrayBefriended',
      'StrayAttacked',
      'StraySettled',
      'StrayFoughtGloom',
      'StrayCaptured',
      'Impact',
      'Scattered',
      'LightDelta',
      'SparkOut',
      'Healed',
      'Captured',
      'Freed',
      'TrustChanged',
      'Joined',
      'RivalChanged',
      'OutpostFounded',
      'OutpostThreatened',
      'OutpostLost',
      'VeteranPromoted',
      'HistoryLine',
      'VeteranLost',
      'ChunkLoaded',
      'BeaconLit',
      'Thrust',
      'Gathered',
      'MoteTaken',
      'BeaconFeed',
      'BeaconFed',
      'PutOn',
      'TakeOff',
      'Landed',
      'Budded',
      'HomeSettled',
      'MineOn',
      'MineOff',
      'RockMined',
      'CrystalSet',
      'SwarmSent',
      'ShadeOut',
      'Attacking',
      'GloomFreed',
      'HeldGiven',
      'RaidSent',
      'RaidWarned',
      'RaidOver',
      'PlanetTaken',
      'Guarding',
    ]);
  });

  it('numbers each type uniquely from 1, leaving 0 unused', () => {
    const ids = Object.values(EventType);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Math.min(...ids)).toBe(1);
    expect(EVENT_TYPE_LIMIT).toBe(Math.max(...ids) + 1);
  });

  it('names types for messages, and says when a type is unknown', () => {
    expect(eventTypeName(EventType.LightDelta)).toBe('LightDelta');
    expect(eventTypeName(999)).toBe('unknown event type 999');
  });
});

describe('PH0.4 event buffer (TEC-04, SIM-05)', () => {
  it('stores every column and grows past its starting capacity without losing events', () => {
    const buffer = new EventBuffer();
    for (let i = 0; i < 1000; i++) buffer.push(EventType.Impact, i, i + 1, i + 2, i / 2, 3);
    expect(buffer.end - buffer.start).toBe(1000);
    const i = buffer.indexOf(700);
    expect([
      buffer.type[i],
      buffer.tick[i],
      buffer.sparkId[i],
      buffer.rockId[i],
      buffer.value[i],
      buffer.source[i],
    ]).toEqual([EventType.Impact, 700, 701, 702, 350, 3]);
  });

  it('keeps the step that just ended and forgets anything older', () => {
    const buffer = new EventBuffer();
    buffer.beginStep();
    push(buffer, EventType.Impact, 1);
    buffer.beginStep();
    push(buffer, EventType.Impact, 2);
    expect(buffer.end - buffer.start).toBe(2);
    buffer.beginStep();
    expect(buffer.end - buffer.start).toBe(1);
    expect(buffer.value[buffer.indexOf(buffer.start)]).toBe(2);
    expect(buffer.stepStart).toBe(buffer.end);
  });
});

describe('PH0.4 event reader', () => {
  it('starts after the events that existed when it was made', () => {
    const buffer = new EventBuffer();
    push(buffer, EventType.Impact, 1);
    const reader = new EventReader(buffer, [EventType.Impact]);
    push(buffer, EventType.Impact, 2);
    expect(readAll(reader)).toEqual([['Impact', 2]]);
  });

  it('returns only the types it wants, each event exactly once', () => {
    const buffer = new EventBuffer();
    const reader = new EventReader(buffer, [EventType.Impact, EventType.SparkOut]);
    push(buffer, EventType.Impact, 1);
    push(buffer, EventType.Contact, 2);
    push(buffer, EventType.SparkOut, 3);
    expect(readAll(reader)).toEqual([
      ['Impact', 1],
      ['SparkOut', 3],
    ]);
    expect(readAll(reader)).toEqual([]);
    push(buffer, EventType.Impact, 4);
    expect(readAll(reader)).toEqual([['Impact', 4]]);
    expect(reader.wants(EventType.Contact)).toBe(false);
  });

  it('sees events across one step boundary, and keeps reading correctly after compaction', () => {
    const buffer = new EventBuffer();
    const reader = new EventReader(buffer, [EventType.Impact]);
    buffer.beginStep();
    push(buffer, EventType.Impact, 1);
    buffer.beginStep();
    push(buffer, EventType.Impact, 2);
    expect(readAll(reader)).toEqual([
      ['Impact', 1],
      ['Impact', 2],
    ]);
    buffer.beginStep(); // compacts away event 1
    push(buffer, EventType.Impact, 3);
    expect(readAll(reader)).toEqual([['Impact', 3]]);
    expect(reader.missed).toBe(0);
  });

  it('counts events it missed by not reading for more than a step', () => {
    const buffer = new EventBuffer();
    const reader = new EventReader(buffer, [EventType.Impact]);
    buffer.beginStep();
    push(buffer, EventType.Impact, 1);
    buffer.beginStep();
    push(buffer, EventType.Impact, 2);
    buffer.beginStep();
    expect(readAll(reader)).toEqual([['Impact', 2]]);
    expect(reader.missed).toBe(1);
  });

  it('skips to the end on request', () => {
    const buffer = new EventBuffer();
    const reader = new EventReader(buffer, [EventType.Impact]);
    push(buffer, EventType.Impact, 1);
    reader.skipToEnd();
    expect(readAll(reader)).toEqual([]);
  });
});
