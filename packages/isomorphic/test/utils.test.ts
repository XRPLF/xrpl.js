import {
  bytesToHex,
  hexToBytes,
  hexToString,
  randomBytes,
  stringToHex,
} from '../utils'

describe('utils', function () {
  it('randomBytes', () => {
    expect(randomBytes(16).byteLength).toEqual(16)
  })

  it('hexToBytes - empty', () => {
    expect(Array.from(hexToBytes(''))).toEqual([])
  })

  it('hexToBytes - zero', () => {
    expect(Array.from(hexToBytes('000000'))).toEqual([0, 0, 0])
  })

  it('hexToBytes - DEADBEEF', () => {
    expect(Array.from(hexToBytes('DEADBEEF'))).toEqual([222, 173, 190, 239])
  })

  it('hexToBytes - DEADBEEF', () => {
    expect(Array.from(hexToBytes('DEADBEEF'))).toEqual([222, 173, 190, 239])
  })

  it('bytesToHex - DEADBEEF', () => {
    expect(bytesToHex([222, 173, 190, 239])).toEqual('DEADBEEF')
  })

  it('bytesToHex - bad hex', () => {
    expect(() => hexToBytes('hello')).toThrow(new Error('Invalid hex string'))
  })

  it('hexToBytes - odd number of characters', () => {
    const error = new Error('Invalid hex string: odd number of characters')
    expect(() => hexToBytes('A')).toThrow(error)
    expect(() => hexToBytes('ABC')).toThrow(error)
  })

  it('bytesToHex - 010203', () => {
    expect(bytesToHex([1, 2, 3])).toEqual('010203')
  })

  it('bytesToHex - DEADBEEF (Uint8Array)', () => {
    expect(bytesToHex(new Uint8Array([222, 173, 190, 239]))).toEqual('DEADBEEF')
  })

  it('hexToString - deadbeef+infinity symbol (HEX ASCII)', () => {
    expect(hexToString('646561646265656658', 'ascii')).toEqual('deadbeefX')
  })

  it('hexToString - deadbeef+infinity symbol (HEX)', () => {
    expect(hexToString('6465616462656566D68D')).toEqual('deadbeef֍')
  })

  it('hexToString - bad hex', () => {
    expect(() => hexToString('hello')).toThrow(new Error('Invalid hex string'))
  })

  it('hexToString - odd number of characters', () => {
    expect(() => hexToString('414')).toThrow(
      new Error('Invalid hex string: odd number of characters'),
    )
  })

  it('stringToHex - deadbeef+infinity symbol (utf8)', () => {
    expect(stringToHex('deadbeef֍')).toEqual('6465616462656566D68D')
  })
})
