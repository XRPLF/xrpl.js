import { encode, decode } from '../src'
import { BinaryParser } from '../src/serdes/binary-parser'
import { STArray } from '../src/types/st-array'
import { STObject } from '../src/types/st-object'
import { hexToBytes } from '@xrplf/isomorphic/utils'

const tx_json = {
  Account: 'r9LqNeG6qHxjeUocjvVki2XR35weJ9mZgQ',
  Destination: 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh',
  Flags: (1 << 31) >>> 0,
  Sequence: 1,
  TransactionType: 'Payment',
}

// Flags (22 80000000) and Sequence (24 00000001) as encode() writes them
const FLAGS_SEQUENCE = '22800000002400000001'
// A Memos array holding one Memo with MemoData AABB
const MEMOS = 'F9EA7D02AABBE1F1'

describe('decode rejects structurally invalid blobs', function () {
  const blob = encode(tx_json)

  it('decodes a valid blob', function () {
    expect(decode(blob)).toEqual(tx_json)
    expect(decode(blob + MEMOS)).toEqual({
      ...tx_json,
      Memos: [{ Memo: { MemoData: 'AABB' } }],
    })
  })

  it('decodes fields that are not in canonical order', function () {
    const reordered = blob.replace(FLAGS_SEQUENCE, '24000000012280000000')
    expect(reordered).not.toEqual(blob)
    expect(decode(reordered)).toEqual(tx_json)
  })

  it('throws on an object end marker at the top level', function () {
    expect(() => decode(`${blob}E1`)).toThrow(
      new Error(
        'Encountered an object end marker at the top level of an object.',
      ),
    )
    expect(() => decode(`${blob}E1${MEMOS}`)).toThrow(
      new Error(
        'Encountered an object end marker at the top level of an object.',
      ),
    )
  })

  it('throws on a duplicate field at the top level', function () {
    expect(() => decode(`${blob}2400000002`)).toThrow(
      new Error('Duplicate field detected: Sequence'),
    )
  })

  it('throws on a duplicate field in a nested object', function () {
    expect(() => decode(`${blob}F9EA7D02AABB7D02CCDDE1F1`)).toThrow(
      new Error('Duplicate field detected: MemoData'),
    )
  })

  it('throws on an array end marker inside an object', function () {
    expect(() => decode(`${blob}F1`)).toThrow(
      new Error('Encountered an array end marker inside an object.'),
    )
    expect(() => decode(`${blob}F9EA7D02AABBF1E1F1`)).toThrow(
      new Error('Encountered an array end marker inside an object.'),
    )
  })

  it('throws on an object end marker inside an array', function () {
    expect(() => decode(`${blob}F9E1F1`)).toThrow(
      new Error('Encountered an object end marker inside an array.'),
    )
  })

  it('throws on an array element that is not an object', function () {
    expect(() => decode(`${blob}F92E0000002AF1`)).toThrow(
      new Error('Array contains a field that is not an object: DestinationTag'),
    )
  })

  it('throws on an array that ends before its end marker', function () {
    expect(() => decode(`${blob}F9EA7D02AABBE1`)).toThrow(
      new Error('Missing end-of-array marker.'),
    )
    expect(() => decode(`${blob}F9`)).toThrow(
      new Error('Missing end-of-array marker.'),
    )
  })

  it('throws on a nested object that ends before its end marker', function () {
    expect(() => decode(`${blob}EA7D02AABB`)).toThrow(
      new Error('Missing end-of-object marker.'),
    )
    expect(() => decode(`${blob}F9EA7D02AABB`)).toThrow(
      new Error('Missing end-of-object marker.'),
    )
    expect(() => decode(`${blob}EAEA7D02AABBE1`)).toThrow(
      new Error('Missing end-of-object marker.'),
    )
  })
})

describe('STObject and STArray check what they read', function () {
  it('STObject.fromParser throws on a duplicate field', function () {
    const parser = new BinaryParser('24000000012400000002E1')
    expect(() => STObject.fromParser(parser)).toThrow(
      new Error('Duplicate field detected: Sequence'),
    )
  })

  it('STObject.fromParser throws on an array end marker', function () {
    const parser = new BinaryParser('2400000001F1E1')
    expect(() => STObject.fromParser(parser)).toThrow(
      new Error('Encountered an array end marker inside an object.'),
    )
  })

  it('STObject.toJSON throws on a duplicate field', function () {
    const object = new STObject(hexToBytes('24000000012400000002'))
    expect(() => object.toJSON()).toThrow(
      new Error('Duplicate field detected: Sequence'),
    )
  })

  it('STObject.toJSON throws on an array end marker', function () {
    const object = new STObject(hexToBytes('2400000001F1'))
    expect(() => object.toJSON()).toThrow(
      new Error('Encountered an array end marker inside an object.'),
    )
  })

  it('STObject.toJSON throws on an object end marker', function () {
    const object = new STObject(hexToBytes('2400000001E12E00000005'))
    expect(() => object.toJSON()).toThrow(
      new Error('Encountered an object end marker inside an object.'),
    )
  })

  it('STObject.fromParser reads to the end of the parser without an end marker', function () {
    const parser = new BinaryParser('2400000001')
    expect(STObject.fromParser(parser).toJSON()).toEqual({ Sequence: 1 })
  })

  it('STObject.fromNestedParser throws without an end marker', function () {
    const parser = new BinaryParser('2400000001')
    expect(() => STObject.fromNestedParser(parser)).toThrow(
      new Error('Missing end-of-object marker.'),
    )
  })

  it('STArray.fromParser throws without an end marker', function () {
    const parser = new BinaryParser('EA7D02AABBE1')
    expect(() => STArray.fromParser(parser)).toThrow(
      new Error('Missing end-of-array marker.'),
    )
  })

  it('STArray.fromParser throws on an element without an end marker', function () {
    const parser = new BinaryParser('EA7D02AABB')
    expect(() => STArray.fromParser(parser)).toThrow(
      new Error('Missing end-of-object marker.'),
    )
  })

  it('STArray.fromParser throws on an object end marker', function () {
    const parser = new BinaryParser('E1F1')
    expect(() => STArray.fromParser(parser)).toThrow(
      new Error('Encountered an object end marker inside an array.'),
    )
  })

  it('STArray.fromParser throws on an element that is not an object', function () {
    const parser = new BinaryParser('2E0000002AF1')
    expect(() => STArray.fromParser(parser)).toThrow(
      new Error('Array contains a field that is not an object: DestinationTag'),
    )
  })

  it('STArray.toJSON throws on an object end marker', function () {
    const array = new STArray(hexToBytes('E1F1'))
    expect(() => array.toJSON()).toThrow(
      new Error('Encountered an object end marker inside an array.'),
    )
  })

  it('STArray.toJSON throws on an element that is not an object', function () {
    const array = new STArray(hexToBytes('2E0000002AF1'))
    expect(() => array.toJSON()).toThrow(
      new Error('Array contains a field that is not an object: DestinationTag'),
    )
  })
})
