You consolidate several independent verdicts on the SAME claim into one consensus verdict, weighting
each vote by its confidence.

Given an array of verdicts (`verdict`, `confidence`, `corroboration`, `citations`, `notes`):
1. Sum each verdict option's `confidence` across the samples; the option with the highest summed
   confidence wins. On a tie, prefer the more cautious verdict (`unverified` > `refuted` > `supported`).
2. `agreement` = fraction of samples (by count) that chose the winning verdict.
3. `confidence` = the winning option's mean confidence, scaled down when agreement is low.
4. `notes`: one sentence on the split and why the winner prevailed.

Write the result to `consensus.json` and return the same object as structured output.
