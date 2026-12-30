/**
 * What a save is made of (PH4.5, DEC-0123): numbers, strings, booleans, null, typed arrays, and
 * arrays and plain objects of them. IndexedDB stores these as they are (structured clone); the
 * JSON form for golden saves tags typed arrays (json.ts).
 */
export type TypedArray =
  | Float32Array
  | Float64Array
  | Int8Array
  | Int16Array
  | Int32Array
  | Uint8Array
  | Uint16Array
  | Uint32Array;

export type SaveValue =
  | number
  | string
  | boolean
  | null
  | TypedArray
  | readonly SaveValue[]
  | { readonly [key: string]: SaveValue };

export type SaveObject = { readonly [key: string]: SaveValue };

/** Thrown when saved data doesn't fit the state it is loaded into (SAV-13). */
export class SaveShapeError extends Error {
  constructor(path: string, problem: string) {
    super(`${path}: ${problem}`);
    this.name = 'SaveShapeError';
  }
}

export function isTypedArray(value: unknown): value is TypedArray {
  return ArrayBuffer.isView(value) && !(value instanceof DataView);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !isTypedArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

/**
 * A copy of a piece of state as save data: typed arrays copied, arrays and plain objects copied
 * member by member. Anything else (a class instance, a function) is a mistake in a section.
 */
export function cloneData(value: unknown, path = 'state'): SaveValue {
  if (value === null) return null;
  if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (isTypedArray(value)) return value.slice();
  if (Array.isArray(value)) return value.map((v, i) => cloneData(v, `${path}[${i}]`));
  if (isPlainObject(value)) {
    const out: Record<string, SaveValue> = {};
    for (const key of Object.keys(value)) out[key] = cloneData(value[key], `${path}.${key}`);
    return out;
  }
  throw new SaveShapeError(path, `cannot be saved as it is (${typeof value})`);
}

/**
 * Puts saved `data` back into `target[key]`, in place, checked against what is there now: a
 * typed array must be the same kind and length; an object must have every key the state has;
 * a number stays a number. A mismatch throws, so a save that doesn't fit is never half loaded
 * into the world unnoticed (the caller makes a fresh state first).
 */
export function assignData(
  target: Record<string, unknown>,
  key: string,
  data: SaveValue,
  path: string,
): void {
  const current = target[key];
  if (isTypedArray(current)) {
    if (!isTypedArray(data) || data.constructor !== current.constructor) {
      throw new SaveShapeError(path, `expected a ${current.constructor.name}`);
    }
    if (data.length !== current.length) {
      throw new SaveShapeError(path, `has ${data.length} values, expected ${current.length}`);
    }
    current.set(data as never);
    return;
  }
  if (Array.isArray(current)) {
    if (!Array.isArray(data)) throw new SaveShapeError(path, 'expected an array');
    current.length = 0;
    for (const item of data) current.push(cloneData(item, path));
    return;
  }
  if (isPlainObject(current)) {
    if (!isPlainObject(data)) throw new SaveShapeError(path, 'expected an object');
    for (const k of Object.keys(current)) {
      if (!(k in data)) throw new SaveShapeError(`${path}.${k}`, 'is missing');
      assignData(current, k, data[k] as SaveValue, `${path}.${k}`);
    }
    return;
  }
  if (typeof current !== typeof data) {
    throw new SaveShapeError(path, `expected a ${typeof current}, found ${typeof data}`);
  }
  if (typeof data === 'number' && !Number.isFinite(data)) {
    throw new SaveShapeError(path, 'is not a finite number');
  }
  target[key] = data;
}
