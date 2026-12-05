import { assert } from 'chai'
import { encodeForSigningClaim } from 'ripple-binary-codec'

import { ValidationError, verifyPaymentChannelClaim } from '../../src'
import signPaymentChannelClaim from '../../src/utils/signPaymentChannelClaim'
import responses from '../fixtures/responses'
import { assertResultMatch } from '../testUtils'

describe('signPaymentChannelClaim', function () {
  it('basic signature matches', function () {
    const channel =
      '3E18C05AD40319B809520F1A136370C4075321B285217323396D6FD9EE1E9037'
    const amount = '.00001'
    const privateKey =
      'ACCD3309DB14D1A4FC9B1DAE608031F4408C85C73EE05E035B7DC8B25840107A'

    const result = signPaymentChannelClaim(channel, amount, privateKey)

    assertResultMatch(
      result,
      responses.signPaymentChannelClaim,
      'signPaymentChannelClaim',
    )
  })

  it('signs and verifies the minimum and maximum XRP amounts', function () {
    const channel =
      '3E18C05AD40319B809520F1A136370C4075321B285217323396D6FD9EE1E9037'
    const privateKey =
      'ACCD3309DB14D1A4FC9B1DAE608031F4408C85C73EE05E035B7DC8B25840107A'
    const publicKey =
      '02F89EAEC7667B30F33D0687BBA86C3FE2A08CCA40A9186C5BDE2DAA6FA97A37D8'

    for (const amount of ['0', '100000000000']) {
      const signature = signPaymentChannelClaim(channel, amount, privateKey)
      assert.isTrue(
        verifyPaymentChannelClaim(channel, amount, signature, publicKey),
      )
    }

    assert.isTrue(
      encodeForSigningClaim({
        channel,
        amount: '100000000000000000',
      }).endsWith('016345785D8A0000'),
    )
  })

  it('throws on an amount that is not a valid XRP amount', function () {
    const channel =
      '3E18C05AD40319B809520F1A136370C4075321B285217323396D6FD9EE1E9037'
    const privateKey =
      'ACCD3309DB14D1A4FC9B1DAE608031F4408C85C73EE05E035B7DC8B25840107A'

    for (const amount of ['-1', '-0.000001', '100000000000.000001']) {
      assert.throws(
        () => signPaymentChannelClaim(channel, amount, privateKey),
        ValidationError,
        /must be between 0 and 100000000000000000 drops/u,
      )
    }
  })
})
