import { isPlainObject, isTypedArray, type SaveValue, type TypedArray } from './data';
import type { StoredSave } from './schema';

/**
 * A save as JSON (PH4.5, DEC-0123): for the golden saves in `tests/saves/` (SAV-02) and, later,
 * export and import (EP-033). Typed arrays become `{"$": kind, "b64": bytes}`; maps become
 * lists of pairs. Pure: no storage, no DOM.
 */
const KINDS = {
  f32: Float32Array,
  f64: Float64Array,
  i8: Int8Array,
  i16: Int16Array,
  i32: Int32Array,
  u8: Uint8Array,
  u16: Uint16Array,
  u32: Uint32Array,
} as const;
type Kind = keyof typeof KINDS;

function kindOf(a: TypedArray): Kind {
  for (const [k, C] of Object.entries(KINDS)) if (a instanceof C) return k as Kind;
  throw new Error('unknown typed array');
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63];
    out += B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (B64.indexOf(clean[i] ?? 'A') << 18) |
      (B64.indexOf(clean[i + 1] ?? 'A') << 12) |
      (B64.indexOf(clean[i + 2] ?? 'A') << 6) |
      B64.indexOf(clean[i + 3] ?? 'A');
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

function encodeValue(v: SaveValue): unknown {
  if (isTypedArray(v)) {
    // Little-endian, as every phone and computer the game runs on stores them.
    const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    return { $: kindOf(v), b64: toBase64(bytes) };
  }
  if (Array.isArray(v)) return v.map(encodeValue);
  if (isPlainObject(v)) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = encodeValue(x as SaveValue);
    return out;
  }
  return v;
}

function decodeValue(v: unknown): SaveValue {
  if (Array.isArray(v)) return v.map(decodeValue);
  if (isPlainObject(v)) {
    const kind = v['$'];
    if (typeof kind === 'string' && typeof v['b64'] === 'string' && kind in KINDS) {
      const bytes = fromBase64(v['b64']);
      const C = KINDS[kind as Kind];
      return new C(bytes.buffer as ArrayBuffer, 0, bytes.byteLength / C.BYTES_PER_ELEMENT);
    }
    const out: Record<string, SaveValue> = {};
    for (const [k, x] of Object.entries(v)) out[k] = decodeValue(x);
    return out;
  }
  if (v === null || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') {
    return v;
  }
  throw new Error(`not save data: ${typeof v}`);
}

export function saveToJson(save: StoredSave): string {
  return JSON.stringify(
    {
      meta: save.meta,
      sections: encodeValue(save.sections as SaveValue),
      explored: [...save.explored].map(([k, v]) => [k, encodeValue(v)]),
      motes: [...save.motes].map(([k, v]) => [k, encodeValue(v)]),
    },
    null,
    1,
  );
}

export function saveFromJson(text: string): StoredSave {
  const raw = JSON.parse(text) as Record<string, unknown>;
  const pairs = <T>(list: unknown, C: new (...a: never[]) => T): Map<number, T> => {
    const out = new Map<number, T>();
    if (!Array.isArray(list)) throw new Error('expected a list of pairs');
    for (const pair of list) {
      const [k, v] = pair as [unknown, unknown];
      const value = decodeValue(v);
      if (typeof k !== 'number' || !(value instanceof C)) throw new Error('bad chunk or page');
      out.set(k, value);
    }
    return out;
  };
  const sections = decodeValue(raw['sections']);
  if (!isPlainObject(sections)) throw new Error('expected sections');
  return {
    meta: raw['meta'] as StoredSave['meta'],
    sections: sections as Record<string, SaveValue>,
    explored: pairs(raw['explored'], Uint8Array),
    motes: pairs(raw['motes'], Uint32Array),
  };
}
