import { decode, encode } from '../src'

const ACCOUNT = 'r9LqNeG6qHxjeUocjvVki2XR35weJ9mZgQ'
// An ML-KEM-1024 encapsulation key is 1,568 bytes
const KEM_PUBLIC_KEY = 'AB'.repeat(1568)

describe('KEMKeySet', () => {
  const register = {
    Account: ACCOUNT,
    Fee: '12',
    Flags: 0,
    Sequence: 1,
    SigningPubKey: '',
    TransactionType: 'KEMKeySet',
    KEMPublicKey: KEM_PUBLIC_KEY,
  }

  it('encodes and decodes a KEMKeySet that registers a key', () => {
    expect(decode(encode(register))).toEqual(register)
  })

  it('encodes and decodes a KEMKeySet that deletes the key', () => {
    const { KEMPublicKey: _, ...remove } = register
    expect(decode(encode(remove))).toEqual(remove)
  })

  it('encodes the transaction type 254 and KEMPublicKey as Blob 244', () => {
    // TransactionType (UInt16, nth 2): field id 0x12, then 0x00FE
    const blob = encode(register)
    expect(blob.startsWith('1200FE')).toBe(true)
    // Blob (type 7) with nth 244: 0x70, 0xF4; a 1,568-byte length: 0xC6 0x5F
    expect(blob).toContain(`70F4C65F${KEM_PUBLIC_KEY}`)
  })
})

describe('KEMPublicKey ledger entry', () => {
  it('encodes and decodes a KEMPublicKey entry', () => {
    const entry = {
      Account: ACCOUNT,
      Flags: 0,
      KEMPublicKey: KEM_PUBLIC_KEY,
      LedgerEntryType: 'KEMPublicKey',
      OwnerNode: '0000000000000000',
      PreviousTxnID: 'E'.repeat(64),
      PreviousTxnLgrSeq: 7,
    }
    expect(decode(encode(entry))).toEqual(entry)
  })
})
