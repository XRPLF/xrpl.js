# @xrplf/isomorphic Release History

## Unreleased

### Fixed

* `hexToBytes` and `hexToString` now throw on a hex string with an odd number of characters. They previously dropped the last character, so `hexToBytes('ABC')` returned the single byte `0xAB`.

## 2.0.0 (2026-12-16)

### BREAKING CHANGES
* Drop support for Node.js 18 and 20. Node.js 20 reached end-of-life on April 30, 2026. The package now requires Node.js 22.12.0 or later.

## 1.0.2 (2026-06-04)
* bump @noble/hashes from 1.8.0 to 2.0.1

## 1.0.1 (2024-06-03)

### Fixed

* Throw error if `hexToBytes` or `hexToString` is provided a string that is not in hex

## 1.0.0 (2024-02-01)

Initial release providing isomorphic and tree-shakable implementations of:

* ripemd160
* sha256
* sha512
* bytesToHash
* hashToBytes
* hexToString
* stringToHex
* randomBytes
* stringToHex
* ws
