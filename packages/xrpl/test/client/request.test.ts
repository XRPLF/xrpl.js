import type { AccountObjectsRequest } from '../../src'
import responses from '../fixtures/responses'
import rippled from '../fixtures/rippled'
import {
  setupClient,
  teardownClient,
  type XrplTestContext,
} from '../setupClient'
import { addressTests, assertResultMatch } from '../testUtils'

describe('client.request', function () {
  let testContext: XrplTestContext

  beforeEach(async () => {
    testContext = await setupClient()
  })
  afterEach(async () => teardownClient(testContext))

  it('accepts a custom response type without an API-version generic', async function () {
    testContext.mockRippled!.addResponse(
      'account_objects',
      rippled.account_objects.normal,
    )
    const response = await testContext.client.request<
      AccountObjectsRequest,
      { result: typeof responses.getAccountObjects }
    >({
      command: 'account_objects',
      account: responses.getAccountObjects.account,
    })

    expect(response.result).toEqual(responses.getAccountObjects)
  })

  it('preserves a generic response override with an explicit API version', async function () {
    testContext.mockRippled!.addResponse(
      'account_objects',
      rippled.account_objects.normal,
    )

    async function requestWithResponse<T>(): Promise<T> {
      return testContext.client.request<AccountObjectsRequest, T, 1>({
        command: 'account_objects',
        account: responses.getAccountObjects.account,
        api_version: 1,
      })
    }

    const response = await requestWithResponse<{
      result: typeof responses.getAccountObjects
    }>()
    expect(response.result).toEqual(responses.getAccountObjects)
  })

  addressTests.forEach(function (testcase) {
    describe(testcase.type, () => {
      it('request account_objects', async function () {
        testContext.mockRippled!.addResponse(
          'account_objects',
          rippled.account_objects.normal,
        )
        const result = await testContext.client.request({
          command: 'account_objects',
          account: testcase.address,
        })

        assertResultMatch(
          result.result,
          responses.getAccountObjects,
          'AccountObjectsResponse',
        )
      })

      it('request account_objects - invalid options', async function () {
        testContext.mockRippled!.addResponse(
          'account_objects',
          rippled.account_objects.normal,
        )
        const result = await testContext.client.request({
          command: 'account_objects',
          account: testcase.address,
        })

        assertResultMatch(
          result.result,
          responses.getAccountObjects,
          'AccountObjectsResponse',
        )
      })
    })
  })
})
