// Bloat a corpus: wrap each source's key content in realistic regulatory filler so the facts hide
// in noise (attention dilution). Tests the context-economy regime the composition's fanout was
// designed for: distilling each long source in isolation vs. one agent reading all long sources.
// The KEY fact sentences are preserved verbatim, buried in the middle of generated padding.
// Usage: node compose-exec/bloat.mjs <in-corpus.json> <out-corpus.json> [words_per_source=700]
import { readFileSync, writeFileSync } from 'node:fs'
const [inp, out, wps = '700'] = process.argv.slice(2)
if (!inp || !out) { console.error('usage: bloat.mjs <in.json> <out.json> [words_per_source]'); process.exit(1) }
const target = Number(wps)
const c = JSON.parse(readFileSync(inp, 'utf8'))

// pool of generic, on-topic regulatory boilerplate sentences (noise — carry no ground-truth facts).
const FILLER = [
  'The framework reflects a broad legislative effort to harmonize data-protection expectations across sectors and to provide legal certainty for organizations of varying size and maturity.',
  'Stakeholders including industry associations, civil-society groups, and academic observers submitted extensive consultation responses during the drafting process, many of which are summarized in the explanatory memoranda.',
  'Implementation guidance emphasizes a risk-based and proportionate approach, recognizing that obligations should scale with the nature, scope, context, and purposes of processing activities.',
  'Commentators have noted that the practical burden of compliance depends heavily on an organization’s existing governance maturity, documentation practices, and the sophistication of its data-mapping capabilities.',
  'Transitional provisions were debated at length, with some arguing for longer lead times and others for accelerated applicability to protect data subjects without undue delay.',
  'A recurring theme in practitioner commentary is the interaction between this regime and adjacent sectoral rules, which can create overlapping or occasionally ambiguous obligations for multinational operators.',
  'Training materials circulated by professional bodies stress the importance of accountability documentation, records of processing, and demonstrable governance rather than mere paper compliance.',
  'Several webinars and conference panels have explored edge cases, including joint-controller arrangements, processor chains, and the treatment of pseudonymized or aggregated datasets.',
  'The text repeatedly underscores principles of transparency, fairness, purpose limitation, data minimization, and storage limitation as the conceptual backbone of the regime.',
  'Observers caution that headline figures and summaries circulating online frequently omit important qualifications, and that the operative text should always be consulted directly.',
  'Industry surveys suggest that smaller organizations tend to underestimate the time required to operationalize new obligations, particularly around vendor management and contractual flow-downs.',
  'Legal analysts have produced lengthy comparative tables mapping each requirement to analogous provisions in other jurisdictions, though such mappings are necessarily approximate.',
  'The supervisory architecture anticipates cooperation mechanisms, mutual assistance, and consistency procedures intended to avoid divergent interpretations across enforcement bodies.',
  'Commentary frequently revisits the tension between innovation and protection, with trade groups urging restraint in enforcement during the early adjustment period.',
  'Guidance notes remind organizations that demonstrating compliance is an ongoing, iterative exercise rather than a one-time project with a fixed completion date.',
]
const pick = (i, k) => FILLER[(i * 7 + k * 3) % FILLER.length]

function bloat(content, i) {
  const words = (s) => (s.match(/\S+/g) || []).length
  const pre = [], post = []
  let total = words(content)
  let k = 0
  while (total < target) {
    const s = pick(i, k)
    if (k % 2 === 0) pre.push(s); else post.push(s)
    total += words(s); k++
    if (k > 40) break
  }
  // key content sits in the MIDDLE, surrounded by filler (worst case for single-pass scanning)
  return [...pre, content, ...post].join(' ')
}

c.corpus = c.corpus.map((src, i) => ({ ...src, content: bloat(src.content, i) }))
writeFileSync(out, JSON.stringify(c, null, 2))
const avg = Math.round(c.corpus.reduce((a, s) => a + (s.content.match(/\S+/g) || []).length, 0) / c.corpus.length)
console.log(`wrote ${out}: ${c.corpus.length} sources, ~${avg} words/source (~${Math.round(avg * c.corpus.length * 1.3)} tokens total source text)`)
