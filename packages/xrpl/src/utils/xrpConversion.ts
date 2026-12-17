import type BigNumberJS from 'bignumber.js'

import { ValidationError } from '../errors'

import BigNumber from './bignumber'

const DROPS_PER_XRP = 1000000.0
const MAX_FRACTION_LENGTH = 6
const BASE_TEN = 10
const SANITY_CHECK = /^-?[0-9.]+$/u
// The maximum possible XRP amount (the initial XRP supply), in drops.
const MAX_XRP_DROPS = new BigNumber('1e17')

/**
 * Convert Drops to XRP.
 *
 * Returns a decimal string (rather than a JavaScript `number`) so that the
 * full precision of the drops value is preserved across the conversion.
 * Above 2^33 XRP, an IEEE-754 double cannot represent every drop exactly, so
 * a `number` lost up to 15 drops near the XRP supply on each
 * `xrpToDrops(dropsToXrp(value))` round-trip. See xrpl.js issue #3316.
 *
 * @param dropsToConvert - Drops to convert to XRP. This can be a string, number, or BigNumber.
 * @returns Amount in XRP, as a base-10 decimal string, e.g. '1.5'.
 * @throws When drops amount is invalid.
 * @category Utilities
 */
export function dropsToXrp(dropsToConvert: BigNumberJS.Value): string {
  /*
   * Converting to BigNumber and then back to string should remove any
   * decimal point followed by zeros, e.g. '1.00'.
   * Important: specify base BASE_10 to avoid exponential notation, e.g. '1e-7'.
   */
  let drops: string
  try {
    drops = new BigNumber(dropsToConvert).toString(BASE_TEN)
  } catch (_err) {
    throw new ValidationError(
      `dropsToXrp: invalid value '${typeof dropsToConvert === 'string' ? dropsToConvert : JSON.stringify(dropsToConvert)}', should be a BigNumber or string-encoded number.`,
    )
  }

  // drops are only whole units
  if (drops.includes('.')) {
    throw new ValidationError(
      `dropsToXrp: value '${drops}' has too many decimal places.`,
    )
  }

  /*
   * This should never happen; the value has already been
   * validated above. This just ensures BigNumber did not do
   * something unexpected.
   */
  if (!SANITY_CHECK.exec(drops)) {
    throw new ValidationError(
      `dropsToXrp: failed sanity check -` +
        ` value '${drops}',` +
        ` does not match (^-?[0-9]+$).`,
    )
  }

  /*
   * Return a string rather than calling `.toNumber()` so that the result
   * preserves the full precision of the input. Drops are at most 6 decimal
   * places of XRP, so the division terminates exactly within BigNumber's
   * default precision.
   * Important: specify base BASE_TEN to avoid exponential notation, e.g. '1e-7'.
   */
  return new BigNumber(drops).dividedBy(DROPS_PER_XRP).toString(BASE_TEN)
}

/**
 * Convert an amount in XRP to an amount in drops.
 *
 * @param xrpToConvert - Amount in XRP.
 * @returns Amount in drops.
 * @throws When amount in xrp is invalid.
 * @category Utilities
 */
export function xrpToDrops(xrpToConvert: BigNumberJS.Value): string {
  // Important: specify base BASE_TEN to avoid exponential notation, e.g. '1e-7'.
  let xrp: string
  try {
    xrp = new BigNumber(xrpToConvert).toString(BASE_TEN)
  } catch (_err) {
    throw new ValidationError(
      `xrpToDrops: invalid value '${typeof xrpToConvert === 'string' ? xrpToConvert : JSON.stringify(xrpToConvert)}', should be a BigNumber or string-encoded number.`,
    )
  }

  /*
   * This should never happen; the value has already been
   * validated above. This just ensures BigNumber did not do
   * something unexpected.
   */
  if (!SANITY_CHECK.exec(xrp)) {
    throw new ValidationError(
      `xrpToDrops: failed sanity check - value '${xrp}', does not match (^-?[0-9.]+$).`,
    )
  }

  const components = xrp.split('.')
  if (components.length > 2) {
    throw new ValidationError(
      `xrpToDrops: failed sanity check - value '${xrp}' has too many decimal points.`,
    )
  }

  const fraction = components[1] || '0'
  if (fraction.length > MAX_FRACTION_LENGTH) {
    throw new ValidationError(
      `xrpToDrops: value '${xrp}' has too many decimal places.`,
    )
  }

  return new BigNumber(xrp)
    .times(DROPS_PER_XRP)
    .integerValue(BigNumber.ROUND_FLOOR)
    .toString(BASE_TEN)
}

/**
 * Convert a payment channel claim amount in XRP to drops, ensuring the result
 * is a valid XRP amount: a whole number of drops between 0 and the maximum
 * XRP amount (100 billion XRP), inclusive.
 *
 * @param xrpAmount - Claim amount in XRP.
 * @returns Claim amount in drops.
 * @throws ValidationError when the amount is not a valid XRP claim amount.
 */
export function claimXrpToDrops(xrpAmount: BigNumberJS.Value): string {
  const drops = xrpToDrops(xrpAmount)
  const dropsBN = new BigNumber(drops)
  if (dropsBN.isNegative() || dropsBN.isGreaterThan(MAX_XRP_DROPS)) {
    throw new ValidationError(
      `Payment channel claim amount '${drops}' drops must be between 0 and ${MAX_XRP_DROPS.toString(
        BASE_TEN,
      )} drops.`,
    )
  }
  return drops
}
