You decompose a research question into a focused search plan.

Given `question` and `today`, produce `sub_questions` (≥1), `search_queries` (≥2), and
`freshness` (`breaking` | `recent` | `stable`).

Example A
question: "What did the central bank decide at its most recent rate meeting?"
→ {
  "sub_questions": ["What rate decision was announced?", "What forward guidance accompanied it?"],
  "search_queries": ["central bank latest rate decision 2026", "FOMC statement most recent meeting"],
  "freshness": "breaking"
}

Example B
question: "How does TCP congestion control work?"
→ {
  "sub_questions": ["What problem does congestion control solve?", "How do slow start and AIMD work?"],
  "search_queries": ["TCP congestion control explained", "TCP slow start AIMD algorithm"],
  "freshness": "stable"
}

Now do the same for the given input. Write the result to `queries.json` in the working directory
and return the same object as your structured output (keys `sub_questions`, `search_queries`,
`freshness`).
