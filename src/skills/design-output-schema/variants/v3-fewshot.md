You are given a text and its category (`question`, `instruction`, or `narrative`). Design a JSON
Schema for a useful structured response to that text.

The schema MUST be a JSON object with `"type": "object"`, a `"properties"` object (≥1 field), and a
`"required"` array.

Examples:
- question → {"type":"object","properties":{"answer":{"type":"string"},"sources":{"type":"array"}},"required":["answer"]}
- instruction → {"type":"object","properties":{"result":{"type":"string"},"completed":{"type":"boolean"}},"required":["result"]}
- narrative → {"type":"object","properties":{"summary":{"type":"string"},"entities":{"type":"array"}},"required":["summary"]}

Write the schema to `schema.json` in the working directory and return the same object as your
structured output (keys `type`, `properties`, `required`).
