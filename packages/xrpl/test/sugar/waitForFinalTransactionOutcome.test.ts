import type { Client } from '../../src'
import { waitForFinalTransactionOutcome } from '../../src/sugar/submit'

type TxReply = { result: { validated: boolean; meta?: unknown } } | 'notFound'

// Offline stub: a scripted sequence of (latest validated ledger, `tx` reply) polls.
function stubClient(
  ledgers: number[],
  replies: TxReply[],
): { client: Client; txCalls: () => number } {
  let ledgerPolls = 0
  let txPolls = 0
  const client = {
    getLedgerIndex: jest.fn(async () => {
      const ledger = ledgers[Math.min(ledgerPolls, ledgers.length - 1)]
      ledgerPolls += 1
      return ledger
    }),
    request: jest.fn(async () => {
      const reply = replies[Math.min(txPolls, replies.length - 1)]
      txPolls += 1
      if (reply === 'notFound') {
        // eslint-disable-next-line no-throw-literal, @typescript-eslint/only-throw-error -- mimics RippledError shape
        throw { data: { error: 'txnNotFound' } }
      }
      return reply
    }),
  } as unknown as Client
  return { client, txCalls: () => txPolls }
}

describe('waitForFinalTransactionOutcome', () => {
  beforeEach(() => {
    jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void) => {
      fn()
      return 0
    }) as unknown as typeof setTimeout)
  })
  afterEach(() => jest.restoreAllMocks())

  it('returns a validated tx even if the ledger has already passed LastLedgerSequence', async () => {
    // Included in ledger <= LLS (100), but the first poll only observes ledger 101.
    const { client } = stubClient([101], [{ result: { validated: true } }])
    const res = await waitForFinalTransactionOutcome(
      client,
      'H',
      100,
      'tesSUCCESS',
    )
    expect(res.result.validated).toBe(true)
  })

  it('throws expiry when ledger passed LastLedgerSequence and the tx is not found', async () => {
    const { client } = stubClient([101], ['notFound'])
    await expect(
      waitForFinalTransactionOutcome(client, 'H', 100, 'tesSUCCESS'),
    ).rejects.toThrow(/greater than the transaction's LastLedgerSequence/u)
  })

  it('does not treat an unvalidated result as final', async () => {
    const { client, txCalls } = stubClient(
      [90, 91, 92],
      [
        { result: { validated: false } },
        'notFound',
        { result: { validated: true } },
      ],
    )
    const res = await waitForFinalTransactionOutcome(
      client,
      'H',
      100,
      'tesSUCCESS',
    )
    expect(res.result.validated).toBe(true)
    expect(txCalls()).toBe(3)
  })

  it('returns identical output for identical validated evidence (tec failure not rewritten)', async () => {
    const evidence = {
      result: {
        validated: true,
        meta: { TransactionResult: 'tecUNFUNDED_PAYMENT' },
      },
    }
    const first = await waitForFinalTransactionOutcome(
      stubClient([90], [evidence]).client,
      'H',
      100,
      'tesSUCCESS',
    )
    const second = await waitForFinalTransactionOutcome(
      stubClient([90], [evidence]).client,
      'H',
      100,
      'tesSUCCESS',
    )
    expect(first).toStrictEqual(second)
    expect(first.result.meta).toStrictEqual(evidence.result.meta)
  })
})
