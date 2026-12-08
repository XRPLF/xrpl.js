import { validateKEMKeySet } from '../../src/models/transactions/kemKeySet'
import { assertTxIsValid, assertTxValidationError } from '../testUtils'

const assertValid = (tx: any): void => assertTxIsValid(tx, validateKEMKeySet)
const assertInvalid = (tx: any, message: string): void =>
  assertTxValidationError(tx, validateKEMKeySet, message)

/**
 * KEMKeySet Transaction Verification Testing.
 *
 * Providing runtime verification testing for each specific transaction type.
 */
describe('KEMKeySet', function () {
  let tx: any

  beforeEach(function () {
    tx = {
      TransactionType: 'KEMKeySet',
      Account: 'rf1BiGeXwwQoi8Z2ueFYTEXSwuJYfV2Jpn',
      Fee: '12',
      Flags: 0,
      KEMPublicKey: 'AB'.repeat(1568),
    } as any
  })

  it(`verifies a KEMKeySet that registers a key`, function () {
    assertValid(tx)
  })

  it(`verifies a KEMKeySet that deletes the key`, function () {
    tx.KEMPublicKey = undefined
    assertValid(tx)
  })

  it(`throws w/ a KEMPublicKey one byte short`, function () {
    tx.KEMPublicKey = 'AB'.repeat(1567)
    assertInvalid(tx, 'KEMKeySet: invalid field KEMPublicKey')
  })
})
