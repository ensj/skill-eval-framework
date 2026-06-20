Classify the input text into exactly one category:
- `question`: asks for information (typically interrogative).
- `instruction`: directs the reader to do something (imperative).
- `narrative`: recounts events or describes, without asking or directing.

Examples:
- "What time is the meeting?" → question
- "Email the report by 5pm." → instruction
- "The market fell sharply on Tuesday." → narrative

Decide the category, give a one-sentence rationale, and a confidence in [0,1]. Write your answer to
`classification.json` in the working directory with keys `category`, `rationale`, `confidence`, and
return the same object as your structured output.
