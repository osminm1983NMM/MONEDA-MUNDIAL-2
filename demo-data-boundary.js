// Local DEMO data boundary. No IO, transport, storage or authorization.
// Reject accessors, hidden fields, symbols and unexpected prototypes before
// reading values. Snapshot each descriptor once; not a sandbox for hostile Proxies.
export function snapshotDemoRecord(value, fields) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Reflect.ownKeys(value).length !== fields.length)
    throw new TypeError('Invalid DEMO record');
  const result = {};
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(value, field);
    if (!descriptor || descriptor.enumerable !== true ||
        !Object.prototype.hasOwnProperty.call(descriptor, 'value'))
      throw new TypeError('Invalid DEMO record');
    result[field] = descriptor.value;
  }
  return Object.freeze(result);
}

// Standard dense arrays only; do not invoke indexed getters or custom iterators.
export function snapshotDemoArray(value) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype)
    throw new TypeError('Invalid DEMO array');
  const length = Object.getOwnPropertyDescriptor(value, 'length')?.value;
  if (!Number.isSafeInteger(length) || length < 0 ||
      Reflect.ownKeys(value).length !== length + 1)
    throw new TypeError('Invalid DEMO array');
  const result = [];
  for (let i = 0; i < length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
    if (!descriptor || descriptor.enumerable !== true ||
        !Object.prototype.hasOwnProperty.call(descriptor, 'value'))
      throw new TypeError('Invalid DEMO array');
    result.push(descriptor.value);
  }
  return Object.freeze(result);
}
