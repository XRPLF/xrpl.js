import { encode, decode, XrplDefinitions } from '../src'
import normalDefinitionsJson from '../src/enums/definitions.json'
import { UInt32 } from '../src/types/uint-32'

const txJson = {
  Account: 'r9LqNeG6qHxjeUocjvVki2XR35weJ9mZgQ',
  Amount: '1000',
  Destination: 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh',
  Fee: '10',
  Flags: 0,
  Sequence: 1,
  TransactionType: 'Payment',
}

describe('encode and decode using new types as a parameter', function () {
  it('can encode and decode a new TransactionType', function () {
    const tx = { ...txJson, TransactionType: 'NewTestTransaction' }
    // Before updating the types, this should not be encodable
    expect(() => encode(tx)).toThrow()

    // Normally this would be generated directly from rippled with something like `server_definitions`.
    // Added here to make it easier to see what is actually changing in the definitions.json file.
    const definitions = JSON.parse(JSON.stringify(normalDefinitionsJson))
    definitions.TRANSACTION_TYPES['NewTestTransaction'] = 222

    const newDefs = new XrplDefinitions(definitions)

    const encoded = encode(tx, newDefs)
    expect(() => decode(encoded)).toThrow()
    const decoded = decode(encoded, newDefs)
    expect(decoded).toEqual(tx)
  })

  it('can encode and decode a new Field', function () {
    const tx = { ...txJson, NewFieldDefinition: 10 }

    // Before updating the types, undefined fields will throw an error
    expect(() => encode(tx)).toThrow()

    // Normally this would be generated directly from rippled with something like `server_definitions`.
    // Added here to make it easier to see what is actually changing in the definitions.json file.
    const definitions = JSON.parse(JSON.stringify(normalDefinitionsJson))

    definitions.FIELDS.push([
      'NewFieldDefinition',
      {
        nth: 100,
        isVLEncoded: false,
        isSerialized: true,
        isSigningField: true,
        type: 'UInt32',
      },
    ])

    const newDefs = new XrplDefinitions(definitions)

    const encoded = encode(tx, newDefs)
    expect(() => decode(encoded)).toThrow()
    const decoded = decode(encoded, newDefs)
    expect(decoded).toEqual(tx)
  })

  it('can encode and decode a new Field nested in STObject in STArray in STObject', function () {
    const tx = {
      ...txJson,
      NewFieldArray: [
        {
          NewField: {
            NewFieldValue: 10,
          },
        },
      ],
    }

    // Before updating the types, undefined fields will throw an error
    expect(() => encode(tx)).toThrow()

    // Normally this would be generated directly from rippled with something like `server_definitions`.
    // Added here to make it easier to see what is actually changing in the definitions.json file.
    const definitions = JSON.parse(JSON.stringify(normalDefinitionsJson))

    definitions.FIELDS.push([
      'NewFieldArray',
      {
        nth: 100,
        isVLEncoded: false,
        isSerialized: true,
        isSigningField: true,
        type: 'STArray',
      },
    ])

    definitions.FIELDS.push([
      'NewField',
      {
        nth: 101,
        isVLEncoded: false,
        isSerialized: true,
        isSigningField: true,
        type: 'STObject',
      },
    ])

    definitions.FIELDS.push([
      'NewFieldValue',
      {
        nth: 102,
        isVLEncoded: false,
        isSerialized: true,
        isSigningField: true,
        type: 'UInt32',
      },
    ])

    const newDefs = new XrplDefinitions(definitions)

    const encoded = encode(tx, newDefs)
    expect(() => decode(encoded)).toThrow()
    const decoded = decode(encoded, newDefs)
    expect(decoded).toEqual(tx)
  })

  it('can encode and decode a new Type', function () {
    const tx = {
      ...txJson,
      TestField: 10, // Should work the same as a UInt32
    }

    // Normally this would be generated directly from rippled with something like `server_definitions`.
    // Added here to make it easier to see what is actually changing in the definitions.json file.
    const definitions = JSON.parse(JSON.stringify(normalDefinitionsJson))
    definitions.TYPES.NewType = 48
    definitions.FIELDS.push([
      'TestField',
      {
        nth: 100,
        isVLEncoded: true,
        isSerialized: true,
        isSigningField: true,
        type: 'NewType',
      },
    ])

    // Test that before updating the types this tx fails to decode correctly. Note that undefined fields will throw an error.
    expect(() => encode(tx)).toThrow()

    class NewType extends UInt32 {
      // Should be the same as UInt32
    }

    const extendedCoreTypes = { NewType }

    const newDefs = new XrplDefinitions(definitions, extendedCoreTypes)

    const encoded = encode(tx, newDefs)
    expect(() => decode(encoded)).toThrow()
    const decoded = decode(encoded, newDefs)
    expect(decoded).toEqual(tx)
  })

  it('removing PermissionValue does not break encoding/decoding', function () {
    // Make a deep copy of definitions
    const definitions = JSON.parse(JSON.stringify(normalDefinitionsJson))

    const originalFieldsLength = definitions.FIELDS.length

    // Remove PermissionValue from definitions
    if (definitions.FIELDS) {
      definitions.FIELDS = definitions.FIELDS.filter(
        (fieldTuple: [string, object]) => fieldTuple[0] !== 'PermissionValue',
      )
    }

    // Verify it was deleted
    const expectedFieldsLength = originalFieldsLength - 1
    expect(definitions.FIELDS.length).toBe(expectedFieldsLength)

    // Create new custom definitions
    const customDefs = new XrplDefinitions(definitions)

    const tx = { ...txJson }

    // It should encode and decode normally, even with PermissionValue missing
    const encoded = encode(tx, customDefs)
    const decoded = decode(encoded, customDefs)

    expect(decoded).toEqual(tx)
  })

  it('can encode and decode Permissions with custom definitions', function () {
    const customDefs = new XrplDefinitions(normalDefinitionsJson)

    const tx = {
      Account: txJson.Account,
      Authorize: txJson.Destination,
      Fee: txJson.Fee,
      Flags: 0,
      Permissions: [
        { Permission: { PermissionValue: 'Payment' } },
        { Permission: { PermissionValue: 'TrustlineAuthorize' } },
      ],
      Sequence: 1,
      TransactionType: 'DelegateSet',
    }

    const encoded = encode(tx, customDefs)
    expect(encoded).toEqual(encode(tx))
    expect(decode(encoded, customDefs)).toEqual(tx)
  })

  it('can encode and decode a Delegate ledger entry with custom definitions', function () {
    const customDefs = new XrplDefinitions(normalDefinitionsJson)

    const entry = {
      LedgerEntryType: 'Delegate',
      Flags: 0,
      Account: txJson.Account,
      Authorize: txJson.Destination,
      Permissions: [{ Permission: { PermissionValue: 'Payment' } }],
      OwnerNode: '0000000000000000',
      PreviousTxnID: 'A'.repeat(64),
      PreviousTxnLgrSeq: 1,
    }

    const encoded = encode(entry, customDefs)
    expect(encoded).toEqual(encode(entry))
    expect(decode(encoded, customDefs)).toEqual(entry)
  })

  it('can encode and decode a permission for a new TransactionType', function () {
    const definitions = JSON.parse(JSON.stringify(normalDefinitionsJson))
    definitions.TRANSACTION_TYPES['NewTestTransaction'] = 222
    const newDefs = new XrplDefinitions(definitions)

    const tx = {
      Account: txJson.Account,
      Authorize: txJson.Destination,
      Fee: txJson.Fee,
      Flags: 0,
      Permissions: [{ Permission: { PermissionValue: 'NewTestTransaction' } }],
      Sequence: 1,
      TransactionType: 'DelegateSet',
    }
    expect(() => encode(tx)).toThrow()

    const encoded = encode(tx, newDefs)
    expect(() => decode(encoded)).toThrow()
    expect(decode(encoded, newDefs)).toEqual(tx)
  })

  it('encodes and decodes a negative FeeAmountDelta (SignedAmount) via the field name', function () {
    // Regression test: definitions.json used to carry two "FeeAmountDelta"
    // FIELDS entries (one typed "Amount", one typed "SignedAmount"), and
    // FieldLookup's forEach overwrote by name in array order, so the
    // "Amount" entry silently won and negative deltas threw on encode.
    // The type override now lives in code (xrpl-definitions-base.ts) so
    // this must work against the single "Amount"-typed entry rippled
    // actually generates.
    const tx = {
      ...txJson,
      TransactionType: 'SponsorshipSet',
      FeeAmountDelta: '-1000',
    }

    const encoded = encode(tx)
    const decoded = decode(encoded)

    expect(decoded.FeeAmountDelta).toEqual('-1000')
  })
})
