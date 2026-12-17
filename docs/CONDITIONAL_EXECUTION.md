# Conditional execution and feedback

## Structured values

Structured Inference requests JSON in local mode through explicit schema instructions, or in native mode through the OpenAI dialect's JSON schema response format. Both modes parse and validate locally. Neither repairs or retries. The attempt retains the original response and validation errors. The supported schema subset includes objects with properties, required fields and additionalProperties false, arrays with items, scalar types and string enums. Schema depth is limited to 8. Structured values are JSON, at most 256 KiB serialized, depth 16, and 1,000 entries per collection. Prototype-related keys and nonfinite numbers are rejected.

Field Extractor requires a named field and an explicit output type. Only the matching typed output is produced alongside the structured value. Comparator orders finite numbers. Boolean Logic accepts actual Booleans and supports AND, OR and NOT.

See the Node Library for port descriptions, examples and limitations. Tests use deterministic fixtures.

## Branches

Conditional Route accepts text or structured JSON and a Boolean. It commits only the selected output. An ordinary node with any connected input absent becomes inactive, and this propagates downstream. Branch Merge accepts exactly one available input. With zero it becomes inactive, and with two it fails. Inactive nodes never execute or produce artifacts. Failures and cancellation stop the run separately. No previous run supplies an inactive input. Optional typed extractor outputs follow the same absence rule.
