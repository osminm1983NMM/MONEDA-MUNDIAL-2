'use strict';
// Isolated candidate arithmetic. Not an authorization or a ledger.
// Separate fiat remittances from both simulated digital-asset lines.
const MAX_MINOR = 100000000n;
// ASCII decimal digits only; unlike a terminal $ anchor this rejects a final
// newline, and rejects whitespace, sign, exponent, fractional and padded forms.
function isCanonicalUnsigned(value, maxDigits, allowZero = true) {
  return typeof value === 'string' && value.length >= 1 && value.length <= maxDigits &&
    !/[^0-9]/.test(value) && (value.length === 1 || value[0] !== '0') &&
    (allowZero || value !== '0');
}
function minor(value, field, allowZero = false) {
  if (!isCanonicalUnsigned(value,9)) throw new TypeError(field);
  const n = BigInt(value);
  if (n > MAX_MINOR || (!allowZero && n === 0n)) throw new RangeError(field);
  return n;
}
// Accept only the exact enumerable own data fields. Snapshot descriptor values
// once, so ordinary JavaScript accessors cannot change a validated amount before
// it is returned. This is a local data boundary, not a security sandbox for Proxies.
function snapshotSyntheticRecord(value, fields, errorMessage = 'unexpected record') {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Reflect.ownKeys(value).length !== fields.length) throw new TypeError(errorMessage);
  const snapshot = {};
  for (const k of fields) {
    const descriptor=Object.getOwnPropertyDescriptor(value,k);
    if (!descriptor || descriptor.enumerable!==true || !Object.hasOwn(descriptor,'value'))
      throw new TypeError(errorMessage);
    // The registered field lists contain only fixed field names.
    snapshot[k]=descriptor.value;
  }
  return Object.freeze(snapshot);
}
// All values are integer minor units. No floating-point or implied exchange rate.
function reviewRemittanceQuote(q, nowMs) {
  q=snapshotSyntheticRecord(q, ['mode','sourceCountry','destinationCountry','sourceCurrency','destinationCurrency',
    'principalMinor','feeMinor','totalMinor','destinationMinor','expiresAtMs']);
  if (q.mode !== 'SYNTHETIC' || q.sourceCountry !== 'US' || q.destinationCountry !== 'HN' ||
      q.sourceCurrency !== 'USD' || q.destinationCurrency !== 'HNL') throw new Error('unsupported simulated corridor');
  const principal = minor(q.principalMinor,'principal');
  const fee = minor(q.feeMinor,'fee',true);
  const total = minor(q.totalMinor,'total');
  minor(q.destinationMinor,'destination');
  if (principal + fee !== total) throw new Error('total mismatch');
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || !Number.isSafeInteger(q.expiresAtMs) ||
      q.expiresAtMs <= nowMs || q.expiresAtMs-nowMs > 15*60*1000) throw new Error('invalid quote expiry');
  // Destination amount is a fixture, not a verified FX quote.
  return Object.freeze({track:'REMITTANCES',mode:'SYNTHETIC',principalMinor:q.principalMinor,
    feeMinor:q.feeMinor,totalMinor:q.totalMinor,destinationMinor:q.destinationMinor,
    sourceCurrency:'USD',destinationCurrency:'HNL',expiresAtMs:q.expiresAtMs,
    settlementAuthorized:false,fxRateVerified:false});
}
// Separate arithmetic review for variable-value asset. No minting, price or listing.
function reviewVariableSupply(s) {
  s=snapshotSyntheticRecord(s,['mode','maxUnits','issuedUnits','reservedUnits']);
  if (s.mode !== 'SYNTHETIC') throw new Error('synthetic only');
  const parse = v => {
    if (!isCanonicalUnsigned(v,30)) throw new TypeError('units');
    return BigInt(v);
  };
  const max=parse(s.maxUnits), issued=parse(s.issuedUnits), reserved=parse(s.reservedUnits);
  if (max===0n || issued+reserved>max) throw new Error('supply ceiling exceeded');
  return Object.freeze({track:'VARIABLE_ASSET',mode:'SYNTHETIC',unallocatedUnits:String(max-issued-reserved),
    issuanceAuthorized:false,marketPriceVerified:false});
}
// Separate synthetic USD reserve arithmetic, not a claim of actual collateral.
function reviewStableReserve(s) {
  s=snapshotSyntheticRecord(s,['mode','outstandingUsdMinor','eligibleReserveUsdMinor','pendingRedemptionUsdMinor']);
  if (s.mode !== 'SYNTHETIC') throw new Error('synthetic only');
  const outstanding=minor(s.outstandingUsdMinor,'outstanding',true);
  const reserve=minor(s.eligibleReserveUsdMinor,'reserve',true);
  const redemption=minor(s.pendingRedemptionUsdMinor,'redemption',true);
  // Pending redemptions are a subset of outstanding liabilities until settled.
  if (redemption>outstanding) throw new Error('redemption exceeds liabilities');
  return Object.freeze({track:'STABLE_ASSET',mode:'SYNTHETIC',arithmeticCovered:reserve>=outstanding,
    shortfallUsdMinor:String(reserve>=outstanding?0n:outstanding-reserve),
    reserveVerified:false,issuanceAuthorized:false,redemptionAuthorized:false});
}
module.exports = Object.freeze({reviewRemittanceQuote,reviewVariableSupply,reviewStableReserve,snapshotSyntheticRecord,isCanonicalUnsigned});
