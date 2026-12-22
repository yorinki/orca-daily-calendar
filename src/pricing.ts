export type Price = { cache: number; in: number; out: number }

/**
 * Official-price snapshot copied from the original Hermes calendar plugin.
 * Prices are USD per million tokens: cache read, input, output.
 */
export const PRICES: Record<string, Price> = {
  'deepseek-v4.1-flash': { cache: 0.003, in: 0.15, out: 0.6 },
  'deepseek-v4-flash': { cache: 0.003, in: 0.15, out: 0.6 },
  'deepseek-chat': { cache: 0.003, in: 0.15, out: 0.6 },
  'deepseek-reasoner': { cache: 0.003, in: 0.15, out: 0.6 },
  'deepseek-v4-pro': { cache: 0.022, in: 0.66, out: 1.98 },
  'claude-sonnet-5': { cache: 0.2, in: 2, out: 10 },
  'claude-opus-5': { cache: 0.5, in: 5, out: 25 },
  'claude-haiku-4-5': { cache: 0.1, in: 1, out: 5 },
  'gpt-4o': { cache: 1.25, in: 2.5, out: 10 },
  'gpt-4o-mini': { cache: 0.075, in: 0.15, out: 0.6 },
  'gpt-4.1': { cache: 0.5, in: 2, out: 8 },
  'gpt-4.1-mini': { cache: 0.1, in: 0.4, out: 1.6 },
  'gemini-4-carbon': { cache: 0.1, in: 2, out: 10 },
  'minimax-m2.7': { cache: 0, in: 0.3, out: 1.2 }
}

/** Normalizes provider prefixes and context-window suffixes so `opencode-go/deepseek-v4.1-flash[1m]` finds its price. */
export function normalizeModel(model: string | null | undefined): string {
  let name = String(model || '')
    .trim()
    .toLowerCase()

  if (!name) {
    return ''
  }

  name = name.replace(/\[[^\]]*\]$/g, '')
  name = name.replace(/^[^/]+\//, '')

  return name
}

export function priceFor(model: string | null | undefined): Price | null {
  const raw = String(model || '')
    .trim()
    .toLowerCase()
  const normalized = normalizeModel(model)
  const keys = [raw, normalized, normalized.replace(/[-_]v?\d+$/, '')]

  for (const key of keys) {
    if (key && Object.prototype.hasOwnProperty.call(PRICES, key)) {
      return PRICES[key]
    }
  }

  return null
}

export type TokenUsage = {
  inputTokens?: number | null
  outputTokens?: number | null
  cacheReadTokens?: number | null
}

/** Estimates USD cost for one session from a price snapshot, or null when the model is unpriced. */
export function estimateCostUsd(model: string | null | undefined, usage: TokenUsage): number | null {
  const price = priceFor(model)

  if (!price) {
    return null
  }

  const input = Math.max(0, Number(usage.inputTokens) || 0)
  const output = Math.max(0, Number(usage.outputTokens) || 0)
  const cache = Math.max(0, Number(usage.cacheReadTokens) || 0)

  return (input * price.in + output * price.out + cache * price.cache) / 1e6
}
