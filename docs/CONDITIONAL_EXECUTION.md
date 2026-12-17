# Conditional execution and feedback

## Structured values

Structured Inference requests JSON in local mode through explicit schema instructions, or in native mode through the OpenAI dialect's JSON schema response format. Both modes parse and validate locally. Neither repairs or retries. The attempt retains the original response and validation errors. The supported schema subset includes objects with properties, required fields and additionalProperties false, arrays with items, scalar types and string enums. Schema depth is limited to 8. Structured values are JSON, at most 256 KiB serialized, depth 16, and 1,000 entries per collection. Prototype-related keys and nonfinite numbers are rejected.

Field Extractor requires a named field and an explicit output type. Only the matching typed output is produced alongside the structured value. Comparator orders finite numbers. Boolean Logic accepts actual Booleans and supports AND, OR and NOT.

See the Node Library for port descriptions, examples and limitations. Tests use deterministic fixtures.

## Branches

Conditional Route accepts text or structured JSON and a Boolean. It commits only the selected output. An ordinary node with any connected input absent becomes inactive, and this propagates downstream. Branch Merge accepts exactly one available input. With zero it becomes inactive, and with two it fails. Inactive nodes never execute or produce artifacts. Failures and cancellation stop the run separately. No previous run supplies an inactive input. Optional typed extractor outputs follow the same absence rule.

## Bounded feedback

A workflow's optional loops array declares exclusive computational membership, a Loop State node, a structured state source, a Boolean condition and a maximum of 1–10 iterations. All members must depend on Loop State. Connect initial state from outside the scope. Select the members and use Create feedback scope to author it. The dashed frame and feedback line show the declared boundary and state return. Its settings are available from the frame or Workflow actions.

The scheduler collapses each scope for outer DAG ordering and executes the body sequentially. Ordinary edges must remain acyclic. A path that leaves and re-enters a scope is invalid. The next iteration receives only the declared state artifact. Other external inputs remain unchanged. The Boolean condition is checked after the body. True wins even on the last iteration. False at the limit ends the loop with an iteration_limit reason. Downstream nodes receive the final iteration's committed artifacts. Missing state or condition fails the run. Nested scopes are unsupported.

Each invocation has an ID, loop ID and one-based iteration. Artifacts retain these identities and their immediate lineage. Human requests have independent IDs and reference the invocation. Pending requests and continuation indices persist in SQLite. Resuming a waiting run uses the frozen snapshot without repeating completed inference. Interrupted active computation is never automatically retried. Node-only execution, replay and pins are unavailable for loop members and their descendants.

## Budgets

Workflow actions exposes maximum model calls (default 20, range 1–20) and active seconds (default 300, range 1–3600). Planning authorizes the smaller of the worst-case call count and the configured maximum. Calls count at dispatch. A further call after the limit stops the run with limited status and budget_exhausted termination. Active time accumulates across suspensions and excludes human waiting. Individual provider deadlines remain independent. Stop aborts active inference or cancels the pending interaction. A completed run can have an iteration_limit outcome.

## Authoring limits

Use Structured Value for initial state, Loop State for the index and carried value, and Field Extractor for typed fields. Connect the updated structured value and Boolean decision within the scope. Do not draw an ordinary feedback wire. Group Frames remain presentation-only. Partial clipboard selection expands to include the entire loop. Imported definitions are validated before execution.

## Schema example

```json
{
  "type": "object",
  "properties": {
    "correct": {"type": "boolean"},
    "feedback": {"type": "string"}
  },
  "required": ["correct", "feedback"],
  "additionalProperties": false
}
```

Native mode requires an object root and all properties required. The OpenAI dialect sends a JSON schema response format. Generic, LM Studio and vLLM dialects use local instruction mode in this implementation. Provider and model support must be verified by the operator.

The Brain Gym numeric check accepts a leading signed decimal or an expression beginning with x = followed by a number. The model separately evaluates the reasoning. Update the expected number and topic together when editing the example. For conceptual exercises, replace the numeric check with an appropriate explicit criterion.

Loop scopes are independent from visual Group Frames. The example uses a structured evaluator result as the next state and the conjunction of the evaluator and numeric check as its stop condition. The final route uses that same conjunction.

## Valid and invalid connections

A valid branch connects a Boolean and a text value to Conditional Route, then connects each output to its own consumer. Connect the two consumer outputs to Branch Merge. The selected consumer runs and the other becomes inactive. The merge receives one value.

A valid feedback scope connects an initial Structured Value outside the scope to Loop State. Inside the scope, use Field Extractor and Boolean Logic to compute the stop condition, and connect an updated structured value to the scope's state source. Declare a finite iteration limit and connect downstream consumers to the scope's results.

An ordinary edge from a downstream node back to Loop State is invalid. The state return is declared in scope settings. A path that exits and re-enters the scope, overlapping scopes, and a missing Boolean condition are also invalid. Connecting two simultaneously active values to Branch Merge fails at execution.
