import { ValidationError } from '../../errors'
import { AuthAccount, Currency, IssuedCurrencyAmount } from '../common'

import {
  Account,
  BaseTransaction,
  isAccount,
  isAmount,
  isArray,
  isCurrency,
  isRecord,
  validateBaseTransaction,
  validateOptionalField,
  validateRequiredField,
} from './common'

const MAX_AUTH_ACCOUNTS = 4

/**
 * Bid on an Automated Market Maker's (AMM's) auction slot.
 *
 * If you win, you can trade against the AMM at a discounted fee until you are outbid or 24 hours have passed.
 * If you are outbid before 24 hours have passed, you are refunded part of the cost of your bid based on how much time remains.
 * You bid using the AMM's LP Tokens; the amount of a winning bid is returned to the AMM,
 * decreasing the outstanding balance of LP Tokens.
 */
export interface AMMBid extends BaseTransaction {
  TransactionType: 'AMMBid'

  /**
   * The definition for one of the assets in the AMM's pool.
   */
  Asset: Currency

  /**
   * The definition for the other asset in the AMM's pool.
   */
  Asset2: Currency

  /**
   * Pay at least this LPToken amount for the slot.
   * Setting this value higher makes it harder for others to outbid you.
   * If omitted, pay the minimum necessary to win the bid.
   */
  BidMin?: IssuedCurrencyAmount

  /**
   * Pay at most this LPToken amount for the slot.
   * If the cost to win the bid is higher than this amount, the transaction fails.
   * If omitted, pay as much as necessary to win the bid.
   */
  BidMax?: IssuedCurrencyAmount

  /**
   * A list of up to 4 additional accounts that you allow to trade at the discounted fee.
   * This cannot include the address of the transaction sender.
   */
  AuthAccounts?: AuthAccount[]
}

/**
 * Verify the form and type of an AMMBid at runtime.
 *
 * @param tx - An AMMBid Transaction.
 * @throws When the AMMBid is Malformed.
 */
export function validateAMMBid(tx: Record<string, unknown>): void {
  validateBaseTransaction(tx)

  validateRequiredField(tx, 'Asset', isCurrency)
  validateRequiredField(tx, 'Asset2', isCurrency)
  validateOptionalField(tx, 'BidMin', isAmount)
  validateOptionalField(tx, 'BidMax', isAmount)

  if (tx.AuthAccounts != null) {
    if (!isArray(tx.AuthAccounts)) {
      throw new ValidationError(
        `AMMBid: AuthAccounts must be an AuthAccount array`,
      )
    }
    if (tx.AuthAccounts.length > MAX_AUTH_ACCOUNTS) {
      throw new ValidationError(
        `AMMBid: AuthAccounts length must not be greater than ${MAX_AUTH_ACCOUNTS}`,
      )
    }
    validateAuthAccounts(tx.Account, tx.AuthAccounts)
  }
}

function validateAuthAccounts(
  senderAddress: Account,
  authAccounts: unknown[],
): boolean {
  authAccounts.forEach((authAccount, index) => {
    if (!isRecord(authAccount)) {
      throw new ValidationError(
        `AMMBid: invalid field AuthAccounts[${index}], expected a valid Record`,
      )
    }
    const paramName = `AuthAccounts[${index}].AuthAccount`
    if (!isRecord(authAccount.AuthAccount)) {
      throw new ValidationError(
        `AMMBid: invalid field ${paramName}, expected a valid Record`,
      )
    }
    const authAccountInner = authAccount.AuthAccount
    validateRequiredField(authAccountInner, 'Account', isAccount, {
      paramName,
      txType: 'AMMBid',
    })
    if (authAccount.AuthAccount.Account === senderAddress) {
      throw new ValidationError(
        `AMMBid: AuthAccounts must not include sender's address`,
      )
    }
  })

  return true
}
