# C007.2 review

**Owner acceptance pending.** No external inference, push or release tag was used.

## Evidence

The [fixture trace](examples/c007-2-context-trace.json) records three actual loopback sends. Content bytes are verified against the received messages. Local estimates use ceiling(bytes / 4). The fixture independently reports four input tokens per call.

| Call | Bytes | Local estimate | Provider input |
| --- | ---: | ---: | ---: |
| Question only | 113 | 29 | 4 |
| With history | 190 | 48 | 4 |
| With Knowledge | 618 | 155 | 4 |

Knowledge includes 448 serialized document bytes and 57 formatting bytes. System and input contribute 56 and 57 bytes respectively in every call. The test sets an illustrative window of 32 tokens to exercise the warning. No actual model window was discovered.

## Manual review

Follow [Context Usage](CONTEXT_USAGE.md). Check the three calls, expand source references, reveal the recorded request deliberately and compare the visible conversation with the participant projection in MultiChat. Disconnect memory and Knowledge and verify the next run. Restart and reopen the first run. Verify unknown windows have no percentage and a configured small window warns. Use a local fixture for review.

## Reproduction

Use Node 24. Run `npm run check`, `npm run build` and `CAPTURE_C007_2=1 npm run test:e2e -- tests/e2e/context-usage.spec.ts --workers=1`. Set `CAPTURE_C007_2_TRACE=1` for the integration trace. Production captures stay in ignored `.data/c007-2/`.

## Limitations

The local token estimate is a byte heuristic. Provider framing and tokenization are unknown. Projection comparison is available for directly connected projection input. No context is automatically shortened. C007.3–5 and Chat Workspace history editing remain outside this slice.

## Verification results

Node 24.24.0 clean offline installation and build passed. The clean checkpoint passed lint, typecheck and 151 tests. Its focused Context Usage and recorded-evidence browser tests passed. The unrelated contextual-panel browser test failed on both the clean checkpoint and the original HEAD, where Task Text is collapsed.

The working tree passed 153 deterministic tests and the final full production browser run passed 134 with one opt-in capture skipped. Pre-existing uncommitted workspace changes are preserved. The first full browser run exposed a leftover fixture profile and an outdated request assertion. Both were corrected before the final run. Production builds retain the Vite large-chunk warning.
