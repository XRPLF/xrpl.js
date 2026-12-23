import { AccountID } from './account-id'
import { Currency } from './currency'
import { Hash192 } from './hash-192'
import { BinaryParser } from '../serdes/binary-parser'
import { SerializedType, JsonObject } from './serialized-type'
import { bytesToHex, concat } from '@xrplf/isomorphic/utils'

/**
 * Constants for separating Paths in a PathSet
 */
const PATHSET_END_BYTE = 0x00
const PATH_SEPARATOR_BYTE = 0xff

/**
 * Constant for masking types of a Hop
 */
const TYPE_ACCOUNT = 0x01
const TYPE_CURRENCY = 0x10
const TYPE_ISSUER = 0x20
const TYPE_MPT = 0x40
const TYPE_ALL = TYPE_ACCOUNT | TYPE_CURRENCY | TYPE_ISSUER | TYPE_MPT

/**
 * The object representation of a Hop, an issuer AccountID, an account AccountID, and a Currency.
 * Alternatively, this could also contain an MPTIssuanceID
 */
interface HopObject extends JsonObject {
  issuer?: string
  account?: string
  currency?: string
  mpt_issuance_id?: string
}

/**
 * TypeGuard for HopObject
 */
function isHopObject(arg): arg is HopObject {
  return (
    arg.issuer !== undefined ||
    arg.account !== undefined ||
    arg.currency !== undefined ||
    arg.mpt_issuance_id !== undefined
  )
}

/**
 * TypeGuard for PathSet
 */
function isPathSet(arg): arg is Array<Array<HopObject>> {
  return (
    (Array.isArray(arg) && arg.length === 0) ||
    (Array.isArray(arg) && Array.isArray(arg[0]) && arg[0].length === 0) ||
    (Array.isArray(arg) && Array.isArray(arg[0]) && isHopObject(arg[0][0]))
  )
}

/**
 * Serialize and Deserialize a Hop
 */
class Hop extends SerializedType {
  /**
   * Create a Hop from a HopObject
   *
   * @param value Either a hop or HopObject to create a hop with
   * @returns a Hop
   * @throws Error if the hop is empty, sets both currency and mpt_issuance_id,
   *   or has an issuer that differs from the issuer in its mpt_issuance_id.
   */
  // eslint-disable-next-line complexity -- one branch per hop field and its checks
  static from(value: Hop | HopObject): Hop {
    if (value instanceof Hop) {
      return value
    }

    if (
      !value.account &&
      !value.currency &&
      !value.mpt_issuance_id &&
      !value.issuer
    ) {
      // An empty type byte would be read back as the end of the PathSet.
      throw new Error(
        'A path hop must contain at least one of account, currency, mpt_issuance_id, or issuer',
      )
    }

    if (value.currency && value.mpt_issuance_id) {
      throw new Error(
        'Currency and mpt_issuance_id are mutually exclusive in a path hop',
      )
    }

    const bytes: Array<Uint8Array> = [Uint8Array.from([0])]

    if (value.account) {
      bytes.push(AccountID.from(value.account).toBytes())
      bytes[0][0] |= TYPE_ACCOUNT
    }

    let mptIssuer: Uint8Array | undefined
    if (value.currency) {
      bytes.push(Currency.from(value.currency).toBytes())
      bytes[0][0] |= TYPE_CURRENCY
    } else if (value.mpt_issuance_id) {
      const mptId = Hash192.from(value.mpt_issuance_id).toBytes()
      // The MPTIssuanceID is a 4-byte sequence followed by the issuer.
      mptIssuer = mptId.slice(4)
      bytes.push(mptId)
      bytes[0][0] |= TYPE_MPT
    }

    if (value.issuer) {
      const issuer = AccountID.from(value.issuer).toBytes()
      if (mptIssuer && bytesToHex(issuer) !== bytesToHex(mptIssuer)) {
        throw new Error(
          'A path hop issuer must match the issuer in its mpt_issuance_id',
        )
      }
      bytes.push(issuer)
      bytes[0][0] |= TYPE_ISSUER
    }

    return new Hop(concat(bytes))
  }

  /**
   * Construct a Hop from a BinaryParser
   *
   * @param parser BinaryParser to read the Hop from
   * @returns a Hop
   * @throws Error if the type byte is empty, sets a bit this codec does not
   *   recognize, or sets both the currency and MPT bits.
   */
  static fromParser(parser: BinaryParser): Hop {
    const type = parser.readUInt8()

    if (type === 0 || type & ~TYPE_ALL) {
      throw new Error(`Invalid path hop type byte: 0x${type.toString(16)}`)
    }

    if (type & TYPE_CURRENCY && type & TYPE_MPT) {
      throw new Error(
        'Currency and mpt_issuance_id are mutually exclusive in a path hop',
      )
    }

    const bytes: Array<Uint8Array> = [Uint8Array.from([type])]

    if (type & TYPE_ACCOUNT) {
      bytes.push(parser.read(AccountID.width))
    }

    if (type & TYPE_CURRENCY) {
      bytes.push(parser.read(Currency.width))
    } else if (type & TYPE_MPT) {
      bytes.push(parser.read(Hash192.width))
    }

    if (type & TYPE_ISSUER) {
      bytes.push(parser.read(AccountID.width))
    }

    return new Hop(concat(bytes))
  }

  /**
   * Get the JSON interpretation of this hop
   *
   * @returns a HopObject, an JS object with optional account, issuer, and currency
   */
  toJSON(): HopObject {
    const hopParser = new BinaryParser(bytesToHex(this.bytes))
    const type = hopParser.readUInt8()

    let account, currency, issuer, mpt_issuance_id
    if (type & TYPE_ACCOUNT) {
      account = (AccountID.fromParser(hopParser) as AccountID).toJSON()
    }

    if (type & TYPE_CURRENCY) {
      currency = (Currency.fromParser(hopParser) as Currency).toJSON()
    }

    if (type & TYPE_MPT) {
      mpt_issuance_id = Hash192.fromParser(hopParser).toHex()
    }

    if (type & TYPE_ISSUER) {
      issuer = (AccountID.fromParser(hopParser) as AccountID).toJSON()
    }

    const result: HopObject = {}
    if (account) {
      result.account = account
    }

    if (issuer) {
      result.issuer = issuer
    }

    if (currency) {
      result.currency = currency
    }

    if (mpt_issuance_id) {
      result.mpt_issuance_id = mpt_issuance_id
    }

    return result
  }

  /**
   * get a number representing the type of this hop
   *
   * @returns a number to be bitwise and-ed with TYPE_ constants to describe the types in the hop
   */
  type(): number {
    return this.bytes[0]
  }
}

/**
 * Class for serializing/deserializing Paths
 */
class Path extends SerializedType {
  /**
   * construct a Path from an array of Hops
   *
   * @param value Path or array of HopObjects to construct a Path
   * @returns the Path
   * @throws Error if the path has no hops.
   */
  static from(value: Path | Array<HopObject>): Path {
    if (value instanceof Path) {
      return value
    }

    if (value.length === 0) {
      // rippled rejects a separator or end byte that does not follow a hop.
      throw new Error('A path must contain at least one hop')
    }

    const bytes: Array<Uint8Array> = []
    value.forEach((hop: HopObject) => {
      bytes.push(Hop.from(hop).toBytes())
    })

    return new Path(concat(bytes))
  }

  /**
   * Read a Path from a BinaryParser
   *
   * @param parser BinaryParser to read Path from
   * @returns the Path represented by the bytes read from the BinaryParser
   */
  static fromParser(parser: BinaryParser): Path {
    const bytes: Array<Uint8Array> = []
    while (!parser.end()) {
      bytes.push(Hop.fromParser(parser).toBytes())

      if (
        parser.peek() === PATHSET_END_BYTE ||
        parser.peek() === PATH_SEPARATOR_BYTE
      ) {
        break
      }
    }
    return new Path(concat(bytes))
  }

  /**
   * Get the JSON representation of this Path
   *
   * @returns an Array of HopObject constructed from this.bytes
   */
  toJSON(): Array<HopObject> {
    const json: Array<HopObject> = []
    const pathParser = new BinaryParser(this.toString())

    while (!pathParser.end()) {
      json.push(Hop.fromParser(pathParser).toJSON())
    }

    return json
  }
}

/**
 * Deserialize and Serialize the PathSet type
 */
class PathSet extends SerializedType {
  /**
   * Construct a PathSet from an Array of Arrays representing paths
   *
   * @param value A PathSet or Array of Array of HopObjects
   * @returns the PathSet constructed from value
   * @throws Error if the PathSet has no paths, or any of its paths has no hops.
   */
  static from<T extends PathSet | Array<Array<HopObject>>>(value: T): PathSet {
    if (value instanceof PathSet) {
      return value
    }

    if (isPathSet(value)) {
      if (value.length === 0) {
        throw new Error('A PathSet must contain at least one path')
      }

      const bytes: Array<Uint8Array> = []

      value.forEach((path: Array<HopObject>) => {
        bytes.push(Path.from(path).toBytes())
        bytes.push(Uint8Array.from([PATH_SEPARATOR_BYTE]))
      })

      bytes[bytes.length - 1] = Uint8Array.from([PATHSET_END_BYTE])

      return new PathSet(concat(bytes))
    }

    throw new Error('Cannot construct PathSet from given value')
  }

  /**
   * Construct a PathSet from a BinaryParser
   *
   * @param parser A BinaryParser to read PathSet from
   * @returns the PathSet read from parser
   */
  static fromParser(parser: BinaryParser): PathSet {
    const bytes: Array<Uint8Array> = []

    while (!parser.end()) {
      bytes.push(Path.fromParser(parser).toBytes())
      bytes.push(parser.read(1))

      if (bytes[bytes.length - 1][0] == PATHSET_END_BYTE) {
        break
      }
    }

    return new PathSet(concat(bytes))
  }

  /**
   * Get the JSON representation of this PathSet
   *
   * @returns an Array of Array of HopObjects, representing this PathSet
   */
  toJSON(): Array<Array<HopObject>> {
    const json: Array<Array<HopObject>> = []
    const pathParser = new BinaryParser(this.toString())

    while (!pathParser.end()) {
      json.push(Path.fromParser(pathParser).toJSON())
      pathParser.skip(1)
    }

    return json
  }
}

export { PathSet }
