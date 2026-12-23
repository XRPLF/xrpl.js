import type { Amount, Currency, IssuedCurrencyAmount } from '../common'
// eslint-disable-next-line import/no-cycle -- shared flag conversion follows MPTokenIssuanceSet
import { convertTxFlagsToNumber } from '../utils/flags'

import { validateAMMMode } from './AMMValidation'
import {
  BaseTransaction,
  GlobalFlagsInterface,
  isAmount,
  isIssuedCurrency,
  isIssuedCurrencyAmount,
  validateBaseTransaction,
  validateOptionalField,
  validateRequiredField,
} from './common'
import type { Transaction } from './transaction'

/**
 * Enum representing values for AMMWithdrawFlags Transaction Flags.
 *
 * @category Transaction Flags
 */
export enum AMMWithdrawFlags {
  tfLPToken = 0x00010000,
  tfWithdrawAll = 0x00020000,
  tfOneAssetWithdrawAll = 0x00040000,
  tfSingleAsset = 0x00080000,
  tfTwoAsset = 0x00100000,
  tfOneAssetLPToken = 0x00200000,
  tfLimitLPToken = 0x00400000,
}

export interface AMMWithdrawFlagsInterface extends GlobalFlagsInterface {
  tfLPToken?: boolean
  tfWithdrawAll?: boolean
  tfOneAssetWithdrawAll?: boolean
  tfSingleAsset?: boolean
  tfTwoAsset?: boolean
  tfOneAssetLPToken?: boolean
  tfLimitLPToken?: boolean
}

/**
 * Withdraw assets from an Automated Market Maker (AMM) instance by returning the AMM's liquidity provider tokens (LP Tokens).
 */
export interface AMMWithdraw extends BaseTransaction {
  TransactionType: 'AMMWithdraw'

  /**
   * The definition for one of the assets in the AMM's pool.
   */
  Asset: Currency

  /**
   * The definition for the other asset in the AMM's pool.
   */
  Asset2: Currency

  /**
   * The amount of one asset to withdraw from the AMM.
   * This must match the type of one of the assets (tokens or XRP) in the AMM's pool.
   */
  Amount?: Amount

  /**
   * The amount of another asset to withdraw from the AMM.
   * If present, this must match the type of the other asset in the AMM's pool and cannot be the same type as Amount.
   */
  Amount2?: Amount

  /**
   * The minimum effective price, in LP Token returned, to pay per unit of the asset to withdraw.
   */
  EPrice?: Amount

  /**
   * How many of the AMM's LP Tokens to redeem.
   */
  LPTokenIn?: IssuedCurrencyAmount
}

/**
 * Verify the form and type of an AMMWithdraw at runtime.
 *
 * @param tx - An AMMWithdraw Transaction.
 * @throws When the AMMWithdraw is Malformed.
 */
// eslint-disable-next-line max-lines-per-function -- keep the mode rules beside the validator
export function validateAMMWithdraw(tx: Record<string, unknown>): void {
  validateBaseTransaction(tx)

  validateRequiredField(tx, 'Asset', isIssuedCurrency)

  validateRequiredField(tx, 'Asset2', isIssuedCurrency)

  validateOptionalField(tx, 'LPTokenIn', isIssuedCurrencyAmount)
  validateOptionalField(tx, 'Amount', isAmount)
  validateOptionalField(tx, 'Amount2', isAmount)
  validateOptionalField(tx, 'EPrice', isAmount)
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- validated transaction record
  const flags = convertTxFlagsToNumber(tx as Transaction)
  validateAMMMode(tx, flags, {
    modes: [
      {
        name: 'tfLPToken',
        flag: AMMWithdrawFlags.tfLPToken,
        required: ['LPTokenIn'],
        allowed: ['LPTokenIn'],
      },
      {
        name: 'tfWithdrawAll',
        flag: AMMWithdrawFlags.tfWithdrawAll,
        required: [],
        allowed: [],
      },
      {
        name: 'tfOneAssetWithdrawAll',
        flag: AMMWithdrawFlags.tfOneAssetWithdrawAll,
        required: ['Amount'],
        allowed: ['Amount'],
      },
      {
        name: 'tfSingleAsset',
        flag: AMMWithdrawFlags.tfSingleAsset,
        required: ['Amount'],
        allowed: ['Amount'],
      },
      {
        name: 'tfTwoAsset',
        flag: AMMWithdrawFlags.tfTwoAsset,
        required: ['Amount', 'Amount2'],
        allowed: ['Amount', 'Amount2'],
      },
      {
        name: 'tfOneAssetLPToken',
        flag: AMMWithdrawFlags.tfOneAssetLPToken,
        required: ['Amount', 'LPTokenIn'],
        allowed: ['Amount', 'LPTokenIn'],
      },
      {
        name: 'tfLimitLPToken',
        flag: AMMWithdrawFlags.tfLimitLPToken,
        required: ['Amount', 'EPrice'],
        allowed: ['Amount', 'EPrice'],
      },
    ],
    fields: ['Amount', 'Amount2', 'EPrice', 'LPTokenIn'],
  })
}
