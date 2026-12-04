import { validatePQKeySet } from '../../src/models/transactions/pqKeySet'
import { assertTxIsValid, assertTxValidationError } from '../testUtils'

const assertValid = (tx: any): void => assertTxIsValid(tx, validatePQKeySet)
const assertInvalid = (tx: any, message: string): void =>
  assertTxValidationError(tx, validatePQKeySet, message)

const KEY_FORM = `F001${'AB'.repeat(46591)}`
const KEY_ID = '6CC356BC0F87F99450C66C29043BC4EC314B4CDD'

/**
 * PQKeySet Transaction Verification Testing.
 *
 * Providing runtime verification testing for each specific transaction type.
 */
describe('PQKeySet', function () {
  let tx: any

  beforeEach(function () {
    tx = {
      TransactionType: 'PQKeySet',
      Account: 'rf1BiGeXwwQoi8Z2ueFYTEXSwuJYfV2Jpn',
      Fee: '46605',
      Flags: 0,
      PQPublicKey: KEY_FORM,
    } as any
  })

  it(`verifies a PQKeySet that publishes a key`, function () {
    assertValid(tx)
  })

  it(`verifies a PQKeySet that publishes a key with PQKeySignature`, function () {
    tx.PQKeySignature = 'CD'.repeat(135)
    assertValid(tx)
  })

  it(`verifies a PQKeySet that deletes a key`, function () {
    tx.PQPublicKey = undefined
    tx.PQKeyID = KEY_ID
    assertValid(tx)
  })

  it(`throws w/ both PQPublicKey and PQKeyID`, function () {
    tx.PQKeyID = KEY_ID
    assertInvalid(
      tx,
      'PQKeySet: exactly one of PQPublicKey and PQKeyID is required',
    )
  })

  it(`throws w/ neither PQPublicKey nor PQKeyID`, function () {
    tx.PQPublicKey = undefined
    assertInvalid(
      tx,
      'PQKeySet: exactly one of PQPublicKey and PQKeyID is required',
    )
  })

  it(`throws w/ a PQPublicKey of the wrong length`, function () {
    tx.PQPublicKey = KEY_FORM.slice(0, -2)
    assertInvalid(tx, 'PQKeySet: invalid field PQPublicKey')
  })

  it(`throws w/ a PQPublicKey that is not a UOV key form`, function () {
    tx.PQPublicKey = `F002${KEY_FORM.slice(4)}`
    assertInvalid(tx, 'PQKeySet: invalid field PQPublicKey')
  })

  it(`throws w/ a PQKeyID of the wrong length`, function () {
    tx.PQPublicKey = undefined
    tx.PQKeyID = `${KEY_ID}00`
    assertInvalid(tx, 'PQKeySet: invalid field PQKeyID')
  })

  it(`throws w/ a PQKeySignature of the wrong length`, function () {
    tx.PQKeySignature = 'CD'.repeat(134)
    assertInvalid(tx, 'PQKeySet: invalid field PQKeySignature')
  })

  it(`throws w/ PQKeySignature and no PQPublicKey`, function () {
    tx.PQPublicKey = undefined
    tx.PQKeyID = KEY_ID
    tx.PQKeySignature = 'CD'.repeat(135)
    assertInvalid(
      tx,
      'PQKeySet: PQKeySignature is allowed only with PQPublicKey',
    )
  })
})
