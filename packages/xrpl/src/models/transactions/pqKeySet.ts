import { ValidationError } from '../../errors'

import {
  BaseTransaction,
  isHexWithByteLength,
  validateBaseTransaction,
  validateOptionalField,
} from './common'

// A UOV key form: 0xF0, type 0x01 (OV-Ip) and the 46,591-byte public key
const UOV_KEY_FORM_BYTES = 46593
const UOV_KEY_FORM_PREFIX = 'F001'
const UOV_KEY_ID_BYTES = 20
const UOV_SIGNATURE_BYTES = 135

const isKeyFormLength = isHexWithByteLength(UOV_KEY_FORM_BYTES)

function isUovKeyForm(inp: unknown): inp is string {
  return (
    isKeyFormLength(inp) &&
    inp.slice(0, UOV_KEY_FORM_PREFIX.length).toUpperCase() ===
      UOV_KEY_FORM_PREFIX
  )
}

/**
 * A PQKeySet transaction publishes a UOV public key in the ledger, or deletes
 * one the account published. It needs the QuantumUOV amendment.
 *
 * @category Transaction Models
 */
export interface PQKeySet extends BaseTransaction {
  TransactionType: 'PQKeySet'
  /**
   * The key form to publish, as hex: 0xF0, the type 0x01 and the 46,591-byte
   * UOV public key (46,593 bytes). The key must sign the transaction: either
   * SigningPubKey is the account reference to this key, or PQKeySignature is
   * present.
   */
  PQPublicKey?: string
  /**
   * The key id of a published key to delete (20 bytes, as hex).
   */
  PQKeyID?: string
  /**
   * A 135-byte UOV signature by the key in PQPublicKey, over the signing data
   * with the multi-signing suffix of Account, when the key does not sign the
   * transaction itself.
   */
  PQKeySignature?: string
}

/**
 * Verify the form and type of a PQKeySet at runtime.
 *
 * @param tx - A PQKeySet Transaction.
 * @throws When the PQKeySet is malformed.
 */
export function validatePQKeySet(tx: Record<string, unknown>): void {
  validateBaseTransaction(tx)

  validateOptionalField(tx, 'PQPublicKey', isUovKeyForm)
  validateOptionalField(tx, 'PQKeyID', isHexWithByteLength(UOV_KEY_ID_BYTES))
  validateOptionalField(
    tx,
    'PQKeySignature',
    isHexWithByteLength(UOV_SIGNATURE_BYTES),
  )

  if ((tx.PQPublicKey === undefined) === (tx.PQKeyID === undefined)) {
    throw new ValidationError(
      'PQKeySet: exactly one of PQPublicKey and PQKeyID is required',
    )
  }
  if (tx.PQKeySignature !== undefined && tx.PQPublicKey === undefined) {
    throw new ValidationError(
      'PQKeySet: PQKeySignature is allowed only with PQPublicKey',
    )
  }
}
