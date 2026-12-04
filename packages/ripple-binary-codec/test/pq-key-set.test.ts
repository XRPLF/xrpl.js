import { decode, encode, encodeForSigning } from '../src'

// A PQKeySet publishes a UOV key form (0xF0 0x01 and a 46,591-byte key);
// PQKeySignature is a 135-byte UOV signature that is not signed over.
const KEY_FORM = `F001${'AB'.repeat(46591)}`
const PQ_KEY_SIGNATURE = 'CD'.repeat(135)
const KEY_ID = '6CC356BC0F87F99450C66C29043BC4EC314B4CDD'

const publish = {
  Account: 'r9LqNeG6qHxjeUocjvVki2XR35weJ9mZgQ',
  Fee: '46603',
  Flags: 0,
  Sequence: 1,
  SigningPubKey: `F1${KEY_ID}`,
  TransactionType: 'PQKeySet',
  PQPublicKey: KEY_FORM,
  PQKeySignature: PQ_KEY_SIGNATURE,
}

describe('PQKeySet', () => {
  it('encodes and decodes a PQKeySet that publishes a key', () => {
    expect(decode(encode(publish))).toEqual(publish)
  })

  it('encodes and decodes a PQKeySet that deletes a key', () => {
    const remove = {
      Account: 'r9LqNeG6qHxjeUocjvVki2XR35weJ9mZgQ',
      Fee: '12',
      Flags: 0,
      Sequence: 2,
      SigningPubKey: `F1${KEY_ID}`,
      TransactionType: 'PQKeySet',
      PQKeyID: KEY_ID,
    }
    expect(decode(encode(remove))).toEqual(remove)
  })

  it('encodes the transaction type 242', () => {
    // TransactionType (UInt16, nth 2): field id 0x12, then 0x00F2
    expect(encode(publish).startsWith('1200F2')).toBe(true)
  })

  it('leaves PQKeySignature out of the signing data', () => {
    const signingData = encodeForSigning(publish)
    // The single-signing prefix STX\0 is 4 bytes
    const signed = decode(signingData.slice(8))
    expect(signed.PQKeySignature).toBeUndefined()
    expect(signed.PQPublicKey).toEqual(KEY_FORM)
    const { PQKeySignature: _, ...unsigned } = publish
    expect(signed).toEqual(unsigned)
  })
})

describe('PQPublicKey ledger entry', () => {
  it('encodes and decodes a PQPublicKey entry', () => {
    const entry = {
      Flags: 0,
      LedgerEntryType: 'PQPublicKey',
      Owner: 'r9LqNeG6qHxjeUocjvVki2XR35weJ9mZgQ',
      OwnerNode: '0000000000000000',
      PQPublicKeyData: 'AB'.repeat(46591),
      PQPublicKeyType: 1,
      PreviousTxnID: 'E'.repeat(64),
      PreviousTxnLgrSeq: 7,
    }
    expect(decode(encode(entry))).toEqual(entry)
  })
})
