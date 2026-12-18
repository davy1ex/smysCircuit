# C007.1 acceptance verification

## Scope and evidence

The audit followed the Chat Completions adapter, execution attempts, SQLite persistence, connection probes, Results and Node Focus. All verification uses loopback fixtures. No live model or external inference was used. C007.2–5 remain outside scope.

The review corrected missing Node Focus metrics, loss of usage on abnormal finish, and promotion of intermediate usage into complete totals. Connection tests now retain their own metrics in the existing probe history. The SQLite migration preserves older rows without inventing measurements.

## Criteria

| Criterion | Evidence |
| --- | --- |
| Stop during streaming | Controlled loopback server sends partial content and repeated usage, then attempts a late completion. The test stops the run, waits past the late send, verifies one measurement event and one terminal event, no committed output, and identical attempts after restarting SQLite. |
| Usage | JSON and streaming fixtures report input, output, total, cached and reasoning counts. Missing usage remains unknown. An abnormal finish retains reported partial usage. Repeated snapshots replace counts. Cached and reasoning counts remain subsets. |
| Timing | Streaming tests assert elapsed time is at least TTFT and verify the throughput formula against recorded values. Nonstreaming has no TTFT. The overlap test distinguishes 3,000 ms of request time from 1,000 ms of workflow wall time. Scheduling remains sequential. |
| Cost | Input 2 and output 8 USD per million with 4 input and 3 output tokens yields 0.000032 USD. Zero and unknown tariffs, separate currencies and frozen historical estimates are tested. |
| Aggregation | Temperature Bench sends three calls. Bounded feedback repeats a real inference twice. Failed, cancelled and incomplete calls prevent complete usage and cost totals. Reused artifacts do not add calls. |
| Interface | Production fixture browser checks expand Results and Node Focus metrics. Provider connection history exposes probe metrics. Unknown and local estimates are labeled. |

## Captured trace

[Anonymized fixture trace](examples/c007-1-fixture-trace.json) contains observed timing and the expected values. Provider identity and start timestamp are redacted. It represents a cancelled call, so its cost is a partial estimate and its complete workflow usage and cost remain unknown.

| Measurement | Expected | Observed |
| --- | --- | --- |
| Calls / terminal events / measurement events | 1 / 1 / 1 | 1 / 1 / 1 |
| Input / output / total / cached | 4 / 1 / 5 / 2 | 4 / 1 / 5 / 2 |
| Partial cost USD | (4 × 2 + 1 × 8) / 1,000,000 | 0.000016 |
| TTFT / duration | 0 ≤ TTFT ≤ duration | 6.048 ms / 54.997 ms |
| Throughput | 1,000 × output / (duration − TTFT) | 20.430 tokens/s |
| Complete usage and cost totals | Unknown | Unknown |

## Limitations

Client measurements include transport and buffering and start after DNS resolution. TTFT uses the first visible content delta. Provider billing may differ from the local estimate, including cached-token discounts. Provider-specific usage support is unverified against live services. Older records and interrupted calls may lack metrics. Parallel scheduling remains unavailable, so overlap is tested using deterministic records.

## Reproduction

Use Node 24, run `npm run check` and `npm run build`, then `npm run test:e2e -- --workers=1`. Set `CAPTURE_C007_TRACE=1` for the acceptance integration test to regenerate the anonymized trace. Set `CAPTURE_C007=1` for the metrics browser test to capture local screenshots under `.data/c007`.

## Verification results


Node 24.24.0 verification
- `npm run check` passed, 150 tests.
- `npm run build` passed with the existing large-chunk warning.
- The initial full production browser run passed 132, skipped 1 and failed 1. The failed right-panel test expected a disclosure removed by parallel node-property work. Its selector was updated and both right-panel tests passed on the final build.
- Final-build metrics and provider browser tests passed, including Results, Node Focus and connection history.
- Local captures are in `.data/c007/results.png` and `.data/c007/node-focus.png`.

The final full production browser regression passed 133 tests with 1 opt-in capture skipped in 7.8 minutes. The earlier right-panel failure was resolved.
