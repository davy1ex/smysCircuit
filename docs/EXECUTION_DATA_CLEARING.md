# Clearing execution data

In Graph, open **Workflow actions → Clear execution data…**. Review the counts and confirm to permanently remove this workflow's recorded runs, generated outputs, intermediate artifacts, events, human interaction history and output pins. Cancel leaves everything intact. Run again to start with fresh outputs.

The workflow definition, node text and system prompts, prompt library, provider profiles and bindings, and saved knowledge remain intact. Other workflows are unaffected. Finish or cancel active executions before clearing. The server checks again before deleting and rejects stale confirmations if the run or pin set changed.

## Contract

The preview endpoint returns counts, an active flag and a token derived from the workflow's run and pin identifiers. The deletion endpoint requires the workflow ID as confirmation and the preview token. Deletion occurs in one SQLite transaction. The engine must be idle because cancellation can still be unwinding after the run becomes terminal. A concurrent execution in another workflow can therefore briefly prevent clearing.

This is logical deletion. SQLite files, WAL files and backups may retain older bytes. The feature does not provide secure erasure or delete external provider records.

## Review

1. Open a workflow with a configured prompt and a completed run. Open the clearing dialog and cancel. Confirm the result remains visible.
2. Open the dialog again, review the counts and confirm. Check History is empty and the canvas no longer shows generated results or pins.
3. Check node prompts, provider selections and the prompt library. Run again with owner authorization for the configured provider, or use a local deterministic fixture.
4. Start a human-interlock workflow and verify clearing is rejected while it waits. Cancel the run before clearing.

The integration tests exercise workflow isolation, retained configuration, stale tokens, origin checks and active runs. The browser test exercises cancellation, confirmation and a fresh run using a loopback fixture.
