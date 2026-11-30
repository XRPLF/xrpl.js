import { STJson } from '../src/types/json'
import { SerializedType } from '../src/types/serialized-type'
import { UInt8 } from '../src/types/uint-8'

describe('STJson', () => {
  it('keeps existing array elements when the array grows', () => {
    const json = new STJson(new Uint8Array())
    const a = UInt8.from(1)
    const b = UInt8.from(2)
    json.setNestedArrayElement('list', 0, a)
    json.setNestedArrayElement('list', 1, b)
    json.setNestedArrayElement('list', 4, UInt8.from(5))

    const list = json.getObjectField('list') as STJson
    expect(list.getArray()).toEqual([a, b, null, null, expect.anything()])
  })
})

describe('SerializedType', () => {
  it('throws when a subclass does not implement getSType', () => {
    expect(() => new SerializedType(new Uint8Array()).getSType()).toThrow(
      'SerializedType.getSType() must be implemented by subclasses',
    )
  })
})
