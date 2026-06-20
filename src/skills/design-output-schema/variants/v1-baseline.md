You are given a text and its category (`question`, `instruction`, or `narrative`). Design a JSON
Schema for a useful structured response to that text.

The schema MUST be a JSON object with:
- `"type": "object"`
- `"properties"`: an object with at least one named field suited to the text and its category
- `"required"`: an array listing the required property names

Write the schema to `schema.json` in the working directory and return the same object as your
structured output (keys `type`, `properties`, `required`).
