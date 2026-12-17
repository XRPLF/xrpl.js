import BigNumberJS from 'bignumber.js'

const MIN_IOU_EXPONENT = -96
const MAX_IOU_EXPONENT = 80
const MAX_IOU_PRECISION = 16

/**
 * A copy of the bignumber.js `BigNumber` class with its own configuration.
 *
 * Using a copy keeps the global configuration of bignumber.js, which an
 * application can change with `BigNumber.config()`, from changing the results
 * of xrpl.js, and keeps xrpl.js from changing that configuration.
 *
 * EXPONENTIAL_AT matches the one ripple-binary-codec uses for IOU amounts
 * (exponents from -96 to 80 with up to 16 significant digits), which used to
 * be set on the shared class when ripple-binary-codec was loaded.
 */
const BigNumber = BigNumberJS.clone({
  EXPONENTIAL_AT: [
    MIN_IOU_EXPONENT - MAX_IOU_PRECISION,
    MAX_IOU_EXPONENT + MAX_IOU_PRECISION,
  ],
})

type BigNumber = BigNumberJS

export default BigNumber
