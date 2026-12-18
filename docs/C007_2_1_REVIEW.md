# C007.2.1 — Context Measurement Accuracy & UX

**Owner acceptance pending.** No live provider was called.

## Number audit

The original C007.2 screenshot used the legacy loopback fixture. Its usage object always contained `prompt_tokens: 4`, `completion_tokens: 3` and `total_tokens: 7`. The 618 bytes were measured from actual serialized message contents, including the Context envelope. The old local estimate was ceiling(618 / 4) = 155. The window of 32 was explicitly configured in the browser test. No server reported that window. The previous percentage was a ratio of an estimate to a configured value.

| Dialect | Usage source | Streaming |
| --- | --- | --- |
| LM Studio | Chat Completions `usage.prompt_tokens`, `completion_tokens`, `total_tokens` when supplied | No usage option added. Missing usage stays unknown. |
| OpenAI | Same fields, with optional cached and reasoning details | Requests `stream_options.include_usage`. Reads usage on chunks including the final usage-only chunk. |
| Custom OpenAI-compatible | Same supported fields when the endpoint returns them | No usage option added. Support depends on the server. |

The adapter validates nonnegative integer counts and forwards snapshots. The executor records provider usage separately from local estimates. Intermediate snapshots are partial. A final snapshot replaces partial counts. An interrupted or missing report never becomes an exact local count. These dialect checks use the same local fixture protocol and do not establish live service behavior.

The window comes from the optional locally configured profile field `runtimeLimits.contextWindowTokens`. Model discovery does not supply it. The reserve comes from the outgoing `max_tokens` or `max_completion_tokens`. Without a configured window there is no remainder. Without a reserve the remainder is explicitly before generation. The window setting may differ from the actual server configuration.

## Reproducible request

The [fictional public request and calculations](examples/c007-2-1-fixture-request.json) were captured at the loopback server and contain no credentials or private resources. The fixture tokenizer counts Unicode word runs, number runs and individual punctuation. It adds role tokens, three framing tokens per message and three reply-priming tokens. This is a deterministic fixture definition, not an LM Studio or OpenAI tokenizer.

The input calculation is 3 + (1 + 3 + 3) + (1 + 5 + 3) + (1 + 104 + 3) = 127 fixture tokens. The local category estimates sum to 5 + 9 + 6 + 96 + 27 = 143. The fixture's output count is 5, so total usage is 132.

The captured input is 127 fixture tokens. The local heuristic estimates 143. The configured window is 500 and the outgoing generation reserve is 50. Remaining capacity is 500 − 127 − 50 = 323. The byte total is 310 UTF-8 content bytes. See the trace for message-level counts and category estimates.

## Review

Select a model node to see the current draft estimate. Inspect a connected dynamic source to see the incomplete label. Run with an approved local fixture. Results and Node Focus prioritize reported input tokens when available and show the local estimate and explanation when counts differ. Expand Context breakdown for estimated category tokens and window information. Technical measurement details contains byte counts. Disable usage in the fixture and verify the estimate and Unknown window. Set a small window to verify the warning.

The local estimator uses Unicode runs as described in [Context Usage](CONTEXT_USAGE.md). It is deliberately approximate and excludes provider-specific framing. No estimated percentage is displayed. The old byte-based records remain readable. C007.3 remains unstarted.

## Verification

Run Node 24 with `npm run check` and `npm run build`. Run `npm run test:e2e -- tests/e2e/context-usage.spec.ts tests/e2e/inference-metrics.spec.ts --workers=1`. Set `CAPTURE_C007_21_TRACE=1` for the dialect integration test to regenerate the public fixture trace. The test matrix covers JSON and streaming for each dialect, missing usage, and a separate intentionally contradictory legacy fixture. Unit tests cover English, Russian, code, mixed text, empty and large inputs, capacity and draft preview.

## Verification results

Node 24.24.0 `npm run check` passed 157 working-tree tests. The full production browser regression passed 134 with one opt-in capture skipped. A final correction marked static Context previews incomplete until their hashes are resolved. The final build and both focused browser tests passed afterward.

A clean checkpoint installation and build passed with 155 tests and both focused browser tests. The build retains the Vite large-chunk warning. Earlier browser attempts exposed a dock toggle assumption and ambiguous test selector. Both were corrected. Pre-existing workspace changes remain outside the checkpoint.
