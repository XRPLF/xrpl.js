# @xrplf/secret-numbers (xrpl-secret-numbers) Release History

Subscribe to [the **xrpl-announce** mailing list](https://groups.google.com/g/xrpl-announce) for release announcements. We recommend that `@xrplf/secret-numbers` users stay up-to-date with the latest stable release.

## Unreleased

### BREAKING CHANGES
* Drop support for Node.js 18 and 20. Node.js 20 reached end-of-life on April 30, 2026. The package now requires Node.js 22.12.0 or later.

### Added
* `Account` accepts the `dilithium` algorithm of `ripple-keypairs` and derives its keypair with that algorithm. These keys work only on a network where the Quantum amendment of XRPLF/rippled#8815 is enabled.
* `Account` accepts the `falcon` algorithm of `ripple-keypairs` and derives its keypair with that algorithm. These keys work only on a network where the QuantumFalcon amendment of XRPLF/rippled `xrplf/falcon` is enabled.
* `Account` accepts the `sphincs` algorithm of `ripple-keypairs`. These keys work only on a network where the QuantumSphincs amendment of XRPLF/rippled `xrplf/sphincs` is enabled.

## 3.0.0 (2026-06-05)

### BREAKING CHANGES:
* `ED25519` is the default signing-algorithm for the default construction of Accounts. Users can explicitly specify `ecdsa-secp256k1` to retrieve the cryptographic material created using older versions of this package.

## 2.0.0 (2025-07-29)

### BREAKING CHANGES:
* Renamed `build/xrplf-secret-numbers-latest.min.js` to `build/xrplf-secret-numbers-latest-min.js`.

## 1.0.0 (2024-02-01)

### BREAKING CHANGES:
* `xrpl-secret-numbers` is now `@xrplf/secret-numbers`.
* The bundled file produced changed from  `dist/browerified.js` to `build/xrplf-secret-numbers-latest.js`.
* Bundle variable is `xrplf_secret_numbers` instead of using browserify's loader.
* * Moved all methods that were on `Utils` are now individually exported.
* `Buffer` has been replaced with `UInt8Array` for both params and return values. `Buffer` may continue to work with params since they extend `UInt8Arrays`.

### Non-Breaking Changes
* Add `xrpl-secret-numbers` by @WietseWind  to the mono repo.
* `unpkg` and `jsdelivr` support was simplified.
* Unit tests run in a browser and node.
* Remove `brorand` as a dependency and use `@xrplf/isomorphic` instead.
* Eliminates 4 runtime dependencies: `base-x`, `base64-js`, `buffer`, and `ieee754`.
