/* eslint-disable no-bitwise -- flags require bitwise operations */
import { XrplDefinitionsBase } from 'ripple-binary-codec'

import { ValidationError } from '../../errors'
import {
  AccountRootFlagsInterface,
  AccountRootFlags,
} from '../ledger/AccountRoot'
import {
  MPTokenIssuanceFlags,
  MPTokenIssuanceFlagsInterface,
  MPTokenIssuanceImmutableFlags,
  MPTokenIssuanceImmutableFlagsInterface,
} from '../ledger/MPTokenIssuance'
import { AccountSetTfFlags } from '../transactions/accountSet'
import { AMMClawbackFlags } from '../transactions/AMMClawback'
import { AMMDepositFlags } from '../transactions/AMMDeposit'
import { AMMWithdrawFlags } from '../transactions/AMMWithdraw'
import { BatchFlags } from '../transactions/batch'
import { GlobalFlags } from '../transactions/common'
import { LoanManageFlags } from '../transactions/loanManage'
import { LoanPayFlags } from '../transactions/loanPay'
import { LoanSetFlags } from '../transactions/loanSet'
import { MPTokenAuthorizeFlags } from '../transactions/MPTokenAuthorize'
import { MPTokenIssuanceCreateFlags } from '../transactions/MPTokenIssuanceCreate'
// eslint-disable-next-line import/no-cycle -- this method is needed to map txn flags
import { MPTokenIssuanceSetFlags } from '../transactions/MPTokenIssuanceSet'
import { NFTokenCreateOfferFlags } from '../transactions/NFTokenCreateOffer'
import { NFTokenMintFlags } from '../transactions/NFTokenMint'
import { OfferCreateFlags } from '../transactions/offerCreate'
import { PaymentFlags } from '../transactions/payment'
import { PaymentChannelClaimFlags } from '../transactions/paymentChannelClaim'
import { SponsorshipSetFlags } from '../transactions/sponsorshipSet'
import { SponsorshipTransferFlags } from '../transactions/sponsorshipTransfer'
import type { Transaction } from '../transactions/transaction'
import { TrustSetFlags } from '../transactions/trustSet'
import { VaultCreateFlags } from '../transactions/vaultCreate'
import { XChainModifyBridgeFlags } from '../transactions/XChainModifyBridge'

import { isFlagEnabled } from '.'

/**
 * Convert an AccountRoot Flags number into an interface for easy interpretation.
 *
 * @param flags - A number which is the bitwise and of all enabled AccountRootFlagsInterface.
 * @returns An interface with all flags as booleans.
 */
export function parseAccountRootFlags(
  flags: number,
): AccountRootFlagsInterface {
  const flagsInterface: AccountRootFlagsInterface = {}

  // If we use keys all will be strings and enums are reversed during transpilation
  Object.values(AccountRootFlags).forEach((flag) => {
    if (
      typeof flag === 'string' &&
      isFlagEnabled(flags, AccountRootFlags[flag])
    ) {
      flagsInterface[flag] = true
    }
  })

  return flagsInterface
}

/**
 * Convert the `Flags` field of an `MPTokenIssuance` ledger object into a typed
 * boolean view of the `lsfMPT*` flags.
 *
 * @param flags - The numeric value of `MPTokenIssuance.Flags`.
 * @returns An interface with each set `lsfMPT*` flag as `true`.
 */
export function parseMPTokenIssuanceFlags(
  flags: number,
): MPTokenIssuanceFlagsInterface {
  const flagsInterface: MPTokenIssuanceFlagsInterface = {}

  Object.values(MPTokenIssuanceFlags).forEach((flag) => {
    if (
      typeof flag === 'string' &&
      isFlagEnabled(flags, MPTokenIssuanceFlags[flag])
    ) {
      flagsInterface[flag] = true
    }
  })

  return flagsInterface
}

/**
 * Convert the `ImmutableFlags` field of an `MPTokenIssuance` ledger object into a
 * typed boolean view of the `lsifMPT*` immutability flags (XLS-94D).
 *
 * @param flags - The numeric value of `MPTokenIssuance.ImmutableFlags`. This
 * field is absent (equivalent to 0) on issuances where nothing has been made
 * immutable and on pre-amendment objects, in which case an empty interface is
 * returned.
 * @returns An interface with each set `lsifMPT*` flag as `true`.
 */
export function parseMPTokenIssuanceImmutableFlags(
  flags: number | undefined,
): MPTokenIssuanceImmutableFlagsInterface {
  const flagsInterface: MPTokenIssuanceImmutableFlagsInterface = {}

  if (flags == null) {
    return flagsInterface
  }

  Object.values(MPTokenIssuanceImmutableFlags).forEach((flag) => {
    if (
      typeof flag === 'string' &&
      isFlagEnabled(flags, MPTokenIssuanceImmutableFlags[flag])
    ) {
      flagsInterface[flag] = true
    }
  })

  return flagsInterface
}

const txToFlag = {
  AccountSet: AccountSetTfFlags,
  AMMClawback: AMMClawbackFlags,
  AMMDeposit: AMMDepositFlags,
  AMMWithdraw: AMMWithdrawFlags,
  Batch: BatchFlags,
  LoanManage: LoanManageFlags,
  LoanPay: LoanPayFlags,
  LoanSet: LoanSetFlags,
  MPTokenAuthorize: MPTokenAuthorizeFlags,
  MPTokenIssuanceCreate: MPTokenIssuanceCreateFlags,
  MPTokenIssuanceSet: MPTokenIssuanceSetFlags,
  NFTokenCreateOffer: NFTokenCreateOfferFlags,
  NFTokenMint: NFTokenMintFlags,
  OfferCreate: OfferCreateFlags,
  PaymentChannelClaim: PaymentChannelClaimFlags,
  Payment: PaymentFlags,
  SponsorshipSet: SponsorshipSetFlags,
  SponsorshipTransfer: SponsorshipTransferFlags,
  TrustSet: TrustSetFlags,
  VaultCreate: VaultCreateFlags,
  XChainModifyBridge: XChainModifyBridgeFlags,
}

function isTxToFlagKey(
  transactionType: string,
): transactionType is keyof typeof txToFlag {
  return transactionType in txToFlag
}

/**
 * Sets a transaction's flags to its numeric representation.
 *
 * @deprecated
 * This utility function is deprecated.
 * Use convertTxFlagsToNumber() instead and use the returned value to modify the Transaction.Flags from the caller.
 *
 * @param tx - A transaction to set its flags to its numeric representation.
 */
export function setTransactionFlagsToNumber(tx: Transaction): void {
  // eslint-disable-next-line no-console -- intended deprecation warning
  console.warn(
    'This function is deprecated. Use convertTxFlagsToNumber() instead and use the returned value to modify the Transaction.Flags from the caller.',
  )

  if (tx.Flags) {
    // eslint-disable-next-line no-param-reassign -- intended param reassign in setter, retain old functionality for compatibility
    tx.Flags = convertTxFlagsToNumber(tx)
  }
}

/**
 * Returns a Transaction's Flags as its numeric representation.
 *
 * @param tx - A Transaction to parse Flags for
 * @param definitions - Custom rippled types to use instead of the default. Used for sidechains and amendments.
 * Only consulted for a TransactionType that has no built-in flags: its flag names are then read from
 * the definitions' `TRANSACTION_FLAGS` (the type's own flags and the `universal` ones).
 * @returns A numerical representation of a Transaction's Flags
 */
export function convertTxFlagsToNumber(
  tx: Transaction,
  definitions?: XrplDefinitionsBase,
): number {
  const txFlags = tx.Flags
  if (txFlags == null) {
    return 0
  }
  if (typeof txFlags === 'number') {
    return txFlags
  }

  if (isTxToFlagKey(tx.TransactionType)) {
    const flagEnum = txToFlag[tx.TransactionType]
    return Object.keys(txFlags).reduce((resultFlags, flag) => {
      if (flagEnum[flag] == null && GlobalFlags[flag] == null) {
        throw new ValidationError(`Invalid flag ${flag}.`)
      }

      return txFlags[flag]
        ? resultFlags | (flagEnum[flag] ?? GlobalFlags[flag])
        : resultFlags
    }, 0)
  }

  // Definitions built by a ripple-binary-codec older than `transactionFlags` do not have it.
  const definedFlags = definitions?.transactionFlags ?? {}
  const validFlags: Record<string, number | undefined> = {
    ...GlobalFlags,
    ...definedFlags.universal,
    ...definedFlags[tx.TransactionType],
  }
  // `>>> 0`: custom flags can use bit 31, which `|` would turn negative.
  return (
    Object.keys(txFlags).reduce((resultFlags, flag) => {
      const value = validFlags[flag]
      if (value == null) {
        throw new ValidationError(
          `Invalid flag ${flag}. Valid flags are ${JSON.stringify(validFlags)}`,
        )
      }

      return txFlags[flag] ? resultFlags | value : resultFlags
    }, 0) >>> 0
  )
}

/**
 * Convert a Transaction flags property into a map for easy interpretation.
 *
 * @param tx - A transaction to parse flags for.
 * @returns A map with all flags as booleans.
 */
export function parseTransactionFlags(tx: Transaction): object {
  const flags = convertTxFlagsToNumber(tx)
  if (flags === 0) {
    return {}
  }

  const booleanFlagMap = {}

  if (isTxToFlagKey(tx.TransactionType)) {
    const transactionTypeFlags = txToFlag[tx.TransactionType]
    Object.values(transactionTypeFlags).forEach((flag) => {
      if (
        typeof flag === 'string' &&
        isFlagEnabled(flags, transactionTypeFlags[flag])
      ) {
        booleanFlagMap[flag] = true
      }
    })
  }

  Object.values(GlobalFlags).forEach((flag) => {
    if (typeof flag === 'string' && isFlagEnabled(flags, GlobalFlags[flag])) {
      booleanFlagMap[flag] = true
    }
  })

  return booleanFlagMap
}
