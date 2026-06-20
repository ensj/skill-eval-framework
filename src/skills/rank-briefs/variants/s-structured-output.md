You are given a research `question` and `candidates` — N briefs that each tried to answer it.
Pick the single best brief and return it.

Judge each candidate on:
- accuracy: claims are backed by a url in its `citations`, nothing contradicted
- coverage: it actually answers the question, no major gap left silent
- honesty: unverified/unknown points are listed in `gaps`, not asserted; `confidence` is justified

Return the best candidate's brief with the same keys (`report_markdown`, `citations`,
`confidence`, `gaps`). You may graft a clearly-better *cited* fact from another candidate, but never
invent citations or facts not present in the candidates. Write the result to `brief.json` in the
working directory and return the same object as structured output.

Return your answer in exactly the specified structured shape, with no extra prose.
