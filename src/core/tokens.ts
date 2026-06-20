// src/core/tokens.ts
// Deterministic, offline token estimate. NOT a real tokenizer — a fixed heuristic that is good
// enough for *relative* comparison on the cost frontier (the whole cost axis lives here). Counts
// whitespace-delimited words and a chars/4 proxy, taking the max so punctuation-dense or single-token
// text is not under-counted. Reproducible: same input -> same number, no network, no deps.
export function estimateTokens(text: string): number {
  if (!text) return 0
  const words = (text.match(/\S+/g) ?? []).length
  return Math.max(words, Math.ceil(text.length / 4))
}
