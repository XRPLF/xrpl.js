import { ValidationError } from '../../errors'

import { GlobalFlags } from './common'

const FULLY_CANONICAL_SIGNATURE_FLAG = 0x80000000
const MAX_UINT32 = 0xffffffff

interface Mode {
  name: string
  flag: number
  required: string[]
  allowed: string[]
  paired?: [string, string]
}

interface ModeRules {
  modes: Mode[]
  fields: string[]
}

/**
 * Validate the numeric range and supported bits of AMM flags.
 *
 * @param transactionType - The transaction type used in validation errors.
 * @param flags - The transaction flags converted to a number.
 * @param modes - The permitted AMM modes.
 * @throws When the flags are out of range or contain unsupported bits.
 */
function validateAMMFlags(
  transactionType: string,
  flags: number,
  modes: Mode[],
): void {
  if (!Number.isInteger(flags) || flags < 0 || flags > MAX_UINT32) {
    throw new ValidationError(
      `${transactionType}: Flags must be an unsigned 32-bit integer`,
    )
  }
  const allowedFlags = modes.reduce(
    // eslint-disable-next-line no-bitwise -- transaction flags are a bit mask
    (mask, mode) => mask | mode.flag,
    // eslint-disable-next-line no-bitwise -- include the legacy universal fully-canonical signature bit
    GlobalFlags.tfInnerBatchTxn | FULLY_CANONICAL_SIGNATURE_FLAG,
  )
  // eslint-disable-next-line no-bitwise -- reject bits outside AMM modes and global flags
  if ((flags & ~allowedFlags) !== 0) {
    throw new ValidationError(`${transactionType}: unsupported flag bits`)
  }
}

/**
 * Validate the mode flag and the fields allowed by that mode.
 *
 * @param tx - The transaction to validate.
 * @param flags - The transaction flags converted to a number.
 * @param rules - The permitted modes and ordered mode-specific fields.
 * @param rules.modes - The permitted mode rules.
 * @param rules.fields - All mode-specific fields in error-reporting order.
 * @throws When the mode or its fields are invalid.
 */
export function validateAMMMode(
  tx: Record<string, unknown>,
  flags: number,
  { modes, fields }: ModeRules,
): void {
  const transactionType = String(tx.TransactionType)
  validateAMMFlags(transactionType, flags, modes)
  // eslint-disable-next-line no-bitwise -- transaction flags are a bit mask
  const selected = modes.filter((mode) => (flags & mode.flag) !== 0)
  if (selected.length !== 1) {
    throw new ValidationError(
      `${transactionType}: exactly one AMM mode is required`,
    )
  }
  const mode = selected[0]
  for (const field of mode.required) {
    if (tx[field] == null) {
      throw new ValidationError(
        `${transactionType}: ${mode.name} requires ${field}`,
      )
    }
  }
  if (
    mode.paired != null &&
    (tx[mode.paired[0]] == null) !== (tx[mode.paired[1]] == null)
  ) {
    throw new ValidationError(
      `${transactionType}: ${mode.paired[0]} and ${mode.paired[1]} must be supplied together with ${mode.name}`,
    )
  }
  for (const field of fields) {
    if (tx[field] != null && !mode.allowed.includes(field)) {
      throw new ValidationError(
        `${transactionType}: ${field} is not allowed with ${mode.name}`,
      )
    }
  }
}
