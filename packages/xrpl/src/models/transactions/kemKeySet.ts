import {
  BaseTransaction,
  isHexWithByteLength,
  validateBaseTransaction,
  validateOptionalField,
} from './common'

// An ML-KEM-1024 encapsulation key (FIPS 203)
const ML_KEM_1024_PUBLIC_KEY_BYTES = 1568

/**
 * A KEMKeySet transaction registers the account's ML-KEM-1024 key in the
 * ledger, replaces it, or deletes it. It needs the QuantumKEM amendment.
 *
 * @category Transaction Models
 */
export interface KEMKeySet extends BaseTransaction {
  TransactionType: 'KEMKeySet'
  /**
   * The ML-KEM-1024 encapsulation key to register, as hex (1,568 bytes). It
   * replaces a key the account registered before. When absent, the
   * transaction deletes the account's key.
   */
  KEMPublicKey?: string
}

/**
 * Verify the form and type of a KEMKeySet at runtime.
 *
 * @param tx - A KEMKeySet Transaction.
 * @throws When the KEMKeySet is malformed.
 */
export function validateKEMKeySet(tx: Record<string, unknown>): void {
  validateBaseTransaction(tx)

  validateOptionalField(
    tx,
    'KEMPublicKey',
    isHexWithByteLength(ML_KEM_1024_PUBLIC_KEY_BYTES),
  )
}
