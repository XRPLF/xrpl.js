# ripple-binary-codec Release History

## Unreleased

### Fixed
* `UInt32.from` now throws on a string that is not a base-10 integer from 0 to 4294967295, matching xrpld. Before, it parsed the string with `parseInt` and truncated the result to 32 bits, so `encode()` turned `"4294967297"` into 1, `"1e3"` and `"1.9"` into 1, `"0x10"` into 16 and `"-1"` into 4294967295. Decimal strings in range, with an optional leading `+`, encode as before.
* The out-of-range error for `UInt8`, `UInt16` and `UInt32` now names the type (for example `Invalid UInt32: ...`) where it said `Invalid Function: ...`.
* Encoding or decoding `Permissions` (a `DelegateSet` transaction or a `Delegate` ledger entry) with definitions passed to `new XrplDefinitions(...)`, for example from `server_definitions`, no longer throws. It used to work only with the built-in definitions.


## 3.0.0 (2026-12-16)

### BREAKING CHANGES
* Drop support for Node.js 18 and 20. Node.js 20 reached end-of-life on April 30, 2026. The package now requires Node.js 22.12.0 or later.
* Remove the `XChainBridge` type and the XChain transactions, ledger entries and fields from the definitions, which xrpld removed ([XRPLF/rippled#8255](https://github.com/XRPLF/rippled/pull/8255)). Encoding or decoding an XChain transaction now throws. A private network that enabled XChainBridge on xrpld 3.5.0 or older should stay on `ripple-binary-codec` 2.x.

### Fixed
* `decode()` now throws on a blob that rippled rejects: an object end marker at the top level or bytes after it, a field that appears twice in the same object, an array end marker inside an object, an array element that is not an object, or an array or nested object that ends before its end marker.

## 2.11.1 (2026-12-02)

### Fixed
* `Amount` now throws for MPT values above `2^63 - 1` instead of encoding a truncated value (#3368).
* `UInt64.from` now throws when given a `bigint` that is negative, or a `bigint` or `number` that does not fit in 64 bits, instead of truncating it.
* `encodeForSigningClaim` now throws if `amount` is not a non-negative integer (in drops) that fits in 64 bits.
* `encode()` and `decode()` now support MPT path hops (`mpt_issuance_id`, path-hop type `0x40`), with or without an `issuer`. When encoding, the `issuer` must match the issuer in the `mpt_issuance_id`. `decode()` now throws an error on a path-hop type byte with an unrecognized bit set, where it previously decoded it incorrectly.

## 2.11.0 (2026-09-11)

### Added
* Add `encodeForSigningCounterparty` / `encodeForMultisigningCounterparty` and `encodeForSigningSponsor` / `encodeForMultisigningSponsor` for the role-specific signing prefixes introduced by `fixCleanup3_4_0`.

### Changed
* Regenerate `definitions.json` from rippled 3.4.0: adds new fields (e.g. `VaultKind`, `SubscriptionDate`, `RedemptionDate`) and **removes Hook/Emit field definitions**, as Hooks is no longer supported. `decode()` of a blob containing a Hook field now throws on the unknown field.

## 2.10.0 (2026-08-20)

### Added
* New SignedAmount type to support negative values
* FeeAmountDelta remapped to SignedAmount wire type

## 2.9.0 (2026-08-13)

### Added
* Add definitions for Confidential Transfers for Multi-Purpose Tokens (XLS-96).
* Add definitions for Sponsored Fees and Reserves (XLS-68).

### Changed
* Add XLS-56 Batch V1_1 support to `signingBatchData` / `encodeForSigningBatch` ([XRPLF/rippled#6446](https://github.com/XRPLF/rippled/pull/6446)).

## 2.8.0 (2026-06-04)

### Fixed
* Fix: Include the last byte in the comparison operator of `Hash[128|256]` types.
* Fix: Validate the input of non-numeric values for `Amount` field.
* Fix: Add validation checks for negative inputs to `read`, `peek` and `skip` methods in the binary-codec.
* Fix: `Amount.toJSON()` no longer mutates the internal buffer for native XRP amounts; subsequent calls and re-serializations now return consistent values (#3319).

## 2.7.0 (2026-02-12)

### Added
* Add `Int32` serialized type.

### Fixed
* Fix STNumber serialization logic to work with large mantissa scale [10^18, 10^19-1].
* Error if a decimal is passed into a `UInt`-typed field.

## 2.6.0 (2025-12-16)

### Added
* Allow `encodeForMultisigning` to work with transactions that have non-empty `SigningPubKey`. Required to encode `LoanSet` transaction by counterparty signers for signing.

## 2.5.1 (2025-10-29)

### Fixed
* Fix serialization/deserialization issues in `Issue` serialized type for MPTIssue.

## 2.5.0 (2025-07-29)

### Added
* Support for `Single Asset Vault` (XLS-65)
* Adds new `STNumber` serialization type.

## 2.4.1 (2025-6-18)

### Fixed
* Adds conditional check for `PermissionValue` so custom definitions (based on previous v2.x versions) don't break.

## 2.4.0 (2025-6-09)

### Added
* Support for `Account Permissions` and `Account Permission Delegation` (XLS-74d, XLS-75d).
* Support for the `Batch` amendment (XLS-56).

### Fixed
* add `MPTCurrency` support in `Issue` (rippled internal type)
* Throw an error during serialization if a field is unknown, rather than silently throwing it away.

## 2.3.0 (2025-2-13)

### Added
* Support for the AMMClawback amendment (XLS-73)
* Support for the Permissioned Domains amendment (XLS-80).

## 2.2.0 (2024-12-23)

### Added
* Support for the Multi-Purpose Token amendment (XLS-33).

## 2.1.0 (2024-06-03)

### Added
* Support for the Price Oracles amendment (XLS-47).
* Support for the `DynamicNFT` amendment (XLS-46)

### Fixed
* Better error handling/error messages for serialization/deserialization errors.

## 2.0.0 (2024-02-01)

### BREAKING CHANGES
* Bump typescript to 5.x
* Remove Node 14 support
* Remove decimal.js and big-integer. Use `BigNumber` from `bignumber.js` instead of `Decimal` and the native `BigInt` instead of `bigInt`.
* Remove `assert` dependency. If you were catching `AssertionError` you need to change to `Error`.
* Remove `create-hash` in favor of `@noble/hashes`
* `Buffer` has been replaced with `UInt8Array` for both params and return values. `Buffer` may continue to work with params since they extend `UInt8Arrays`.

### Non-Breaking Changes
* Update type definitions which causing errors in tests that the code already supported
  * `makeParser` to accept a `Buffer` in addition to `string`
  * `SerializedType` constructor allows not passing in a byte array
  * `Comparable` is now a generic type so that it allows `compareTo` methods to take more that the type itself.
* Eliminates 4 runtime dependencies: `base-x`, `base64-js`, `buffer`, and `ieee754`.

### Changes
* Update type definitions which causing errors in tests that the code already supported
    * `makeParser` to accept a `Buffer` in addition to `string`
    * `SerializedType` constructor allows not passing in a byte array
    * `Comparable` is now a generic type so that it allows `compareTo` methods to take more that the type itself.

## 1.11.0 (2023-11-30)
### Added
- Support for the DID amendment (XLS-40).

## 1.10.0 (2023-09-27)
### Added
- Support for the XChainBridge amendment (XLS-38).

## 1.9.0 (2023-08-24)

### Added
* Add AMM support [XLS-30](https://github.com/XRPLF/XRPL-Standards/discussions/78)
* Updated to include latest updates to `definitions.json`.

### Fixed
* Fix source-maps not finding their designated source

## 1.8.0 (2023-08-07)

### Added
* Added Clawback transaction type

## 1.7.1 (2023-07-18)
### Fixed
* Passing Definitions from `STObject` to `STArray` back to `STObject`, both for signing & decoding (to JSON)

## 1.7.0 (2023-07-12)
### Added
* `NetworkId` field support

## 1.6.0 (2023-06-13)
### Added
- Allow custom type definitions to be used for encoding/decoding transactions at runtime (e.g. for sidechains/new amendments)
- Adds support for npm v9

## 1.5.0 (2023-03-08)
### Changed
- All tests now use the Jest test runner and have been refactored for consistency across all packages

## 1.4.2 (2022-06-27)
- Fixed standard currency codes with lowercase and allowed symbols not decoding into standard codes.

## 1.4.1 (2022-06-02)
- Added a clearer error message for trying to encode an invalid transaction. (Ex. With an incorrect TransactionType)

## 1.4.0 (2022-04-18)
- Updated NFT definitions to match 1.9.0's breaking naming changes

## 1.3.2 (2022-02-02)
- Fixed error being raised when decoding issued currencies in non-standard formats that decode to XRP (#1920)
- Fix ISO when parsing currency code (#1921)
- Internal - build(deps-dev):
  - bump webpack from 5.66.0 to 5.68.0 (#1910)
  - bump webpack-cli from 4.9.1 to 4.9.2 (#1911)
  - bump eslint-plugin-mocha from 9.0.0 to 10.0.3 (#1912)
  - bump @types/node from 16.11.11 to 17.0.14 (#1913)
  - bump @types/mocha from 9.0.0 to 9.1.0 (#1914)
  - bump typescript from 4.5.2 to 4.5.5 (#1918)
  - bump typedoc from 0.22.10 to 0.22.11 (#1916)
  - bump chai from 4.3.4 to 4.3.6 (#1915)

## 1.3.1 (2022-01-28)
- Fix "homepage" field in package.json

## 1.3.0 (2021-12-17)
### Added
- Exported `TRANSACTION_TYPES` value
### Fixed
- Adds missing fields from XLS-20 NFT implementation

## 1.2.3 (2022-2-2)
- Fix issue where ISO is invalid when parsing currency code

## 1.2.2 (2021-12-02)
- Fix issue where unsupported currency codes weren't being correctly processed
- Added a workaround for rippled UNLModify encoding bug (#1830)

## 1.2.1 (2021-12-01)
- Fix issue where npm < 7 could not install the library

## 1.2.0 (2021-11-15)
- Converts ripple-binary-codec into a monorepo with ripple-address-codec,
  ripple-keypairs, and xrpl
- Adds preliminary support for XLS-20 NFT definitions

## 1.1.3 (2021-06-11)
- Fix for case UInt64.from string allowing lowercase hex (#135)
- Fix for `ValidatorToReEnable` field code (#130)

## 1.1.2 (2021-03-10)
- Fix for case UInt64.from string '0' due to changes in rippled 1.7.0

## 1.1.1 (2021-02-12)
- PathSet.toJSON() does not return undefined values
- Add support for X-Addresses in Issued Currency Amounts
- Fix STArray error message

## 1.1.0 (2020-12-03)
- Add support for Tickets (TicketBatch amendment)
- Fix web browser compatibility

## 1.0.2 (2020-09-11)
- Allow currencies to be encoded from any 3 character ASCII code

## 1.0.1 (2020-09-08)
- Filter out fields with undefined values

## 1.0.0 (2020-08-17)

- Migrate to TypeScript
  - Javascript classes used
  - Generics for constructing core types
- Reduced dependencies
  - Dependent on create-hash, decimal.js, ripple-address-codec
- Migrate testing to Jest and added tests
  - Tests for pseudo-transactions
- Added support for NegativeUNL pseudo-transactions

## 0.2.6 (2019-12-31)

- Update dependencies
  - decimal.js, fs-extra, mocha, handlebars, bn.js, babel-eslint, ripple-address-codec

## 0.2.5 (2019-12-14)

- Add support for AccountDelete (#37)

## 0.2.4 (2019-09-04)

- Update ripple-address-codec to 3.0.4

## 0.2.3 (2019-08-29)

- Expand node version compatibility (#32, #33)

## 0.2.2 (2019-07-26)

- Input validation - Amount and Fee should not allow fractional XRP drops ([#31](https://github.com/ripple/ripple-binary-codec/issues/31))
- Fix lint errors
- Update dependencies (including lodash and mocha)
- Require node 10 (.nvmrc)
- Remove assert-diff
- Remove codecov.io as it did not appear to work. The `package.json` script was:
  - `"codecov": "cat ./coverage/coverage.json | ./node_modules/codecov.io/bin/codecov.io.js"`

## 0.2.1

- Add tecKILLED from amendment fix1578 (PR #27 fixes #25)

## 0.2.0

- Add DepositPreauth fields
  - https://developers.ripple.com/depositauth.html

## 0.1.14

- Skip amount validation when deserializing f72c115

## 0.1.13

- Add Check, CheckCreate, CheckCash, CheckCancel

## 0.1.11

- Add ledger header decode function

## 0.1.8

## 0.1.7

## 0.1.6

## 0.1.3
