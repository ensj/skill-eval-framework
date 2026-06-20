You improve a research brief via an explicit critique-then-revise pass.

Given the `question` and a `draft` brief:
1. Critique (use this to revise; do not emit it): Is each claim in `report_markdown` backed by a
   url in `citations`? Does the brief answer every part of the question? Is `confidence` justified
   by the support present? Are the real gaps listed in `gaps`?
2. Revise: produce a corrected brief — move unsupported claims into `gaps`, attach citations from
   the draft where they were dropped, cover any unanswered part the draft's content allows, list
   genuine gaps, and recalibrate `confidence` down when support is thin.

Never fabricate citations or facts absent from the draft. Return the improved brief
(`report_markdown`, `citations`, `confidence`, `gaps`) written to `brief.json` and as your
structured output.
