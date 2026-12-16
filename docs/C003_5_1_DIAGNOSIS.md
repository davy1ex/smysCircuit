# C003.5.1 runtime diagnosis

## Evidence

The owner runtime SQLite database was opened read-only. The saved Brain Gym definition at revision 27 had no operator exposure entries on any node. The current portable example contains exposure entries. The old Operator workspace enumerated only saved entries, so the existing definition displayed no controls. The component registry already declared the relevant presentations. Reading the workflow does not migrate or rewrite it.

Three recorded Brain Gym runs failed on Exercise Generator with “Provider timed out” after 60,026 ms, 60,011 ms and 60,016 ms. The latest recorded first content arrived around 26.45 seconds and the last content around 59.99 seconds. It had 473 deltas and 3,063 characters of partial text. The other runs also contained partial streaming. No committed result was recorded for the failed node. Downstream nodes were skipped.

The recorded provider was the loopback OpenAI-compatible endpoint at 127.0.0.1:1234/v1 using google/gemma-4-e4b. No credentials or input text are included here.

## Interpretation

The provider adapter applies an absolute 60-second abort deadline to the request, including an active stream. Its timeout classification and recorded elapsed times explain the observed failure. The evidence does not establish a model or LM Studio defect, why generation took that long, or whether the provider would eventually have sent a valid finish and end marker.

The adapter requires a normal finish reason and end marker before committing streamed output. Cancellation and timeout abort the request. Parsing, stream termination, transport and HTTP failures remain distinct from a timeout. The runtime previously persisted the safe message alone. The server has logging disabled, and no provider-side logs were available in the recorded application evidence.

## Correction and limits

Keep the existing production deadline and single-call behavior. Record sanitized failure code and stage, with the deadline or HTTP status where applicable. Show the failed node, uncommitted partial output and inspector navigation. Historical records retain their original evidence and may lack structured diagnostics.

A deterministic loopback stream that stays open after emitting content verifies the deadline path with a shortened test-only timeout. No live inference or probe was performed. No automatic retry is offered. A new run requires an explicit user action and may incur another model call.
