import { assert, test } from 'orca/testing'
import { estimateCostUsd, normalizeModel, priceFor } from './pricing'

test('normalizes provider prefixes and context suffixes', () => {
  assert.equal(normalizeModel('opencode-go/deepseek-v4.1-flash'), 'deepseek-v4.1-flash')
  assert.equal(normalizeModel('deepseek-v4.1-flash[1m]'), 'deepseek-v4.1-flash')
  assert.equal(normalizeModel('OpenCode-Go/DeepSeek-V4.1-Flash[1m]'), 'deepseek-v4.1-flash')
  assert.equal(normalizeModel(null), '')
})

test('finds prices for known models and rejects unknown ones', () => {
  const price = priceFor('opencode-go/deepseek-v4.1-flash[1m]')
  assert.ok(price)
  assert.equal(price?.in, 0.15)
  assert.equal(priceFor('gpt-6.3-astra'), null)
})

test('estimates cost from input, output and cache reads', () => {
  const cost = estimateCostUsd('deepseek-v4.1-flash', {
    inputTokens: 1_000_000,
    outputTokens: 1_000_000,
    cacheReadTokens: 1_000_000
  })
  assert.ok(cost !== null)
  assert.ok(Math.abs((cost ?? 0) - (0.15 + 0.6 + 0.003)) < 1e-9)
  assert.equal(estimateCostUsd('unknown-model', { inputTokens: 1000 }), null)
})
