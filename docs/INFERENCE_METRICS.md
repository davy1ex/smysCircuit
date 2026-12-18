# C007.1 Inference Metrics

## Usage

Set an optional tariff in **Models & Providers → Model pricing**. Enter input and output prices per million tokens, a three-letter currency and the price source. Leave all fields blank for unknown pricing. Enter zero explicitly for free usage. Changing the endpoint or model clears the UI tariff. Managed environment profiles currently have no editable tariff.

Run a workflow explicitly. Open **Operator Dock → Results**, select a model component and expand **Call metrics**. Expand **Workflow inference** for totals across sent calls. Historical calls without metrics remain unknown. Pins do not incur a new call. Connection tests also retain metrics under Models & Providers → Connection test history.

## Contract and measurement

The existing provider gateway and execution attempt record each sent request once. The attempt stores a tariff snapshot, requested and optionally reported model identity, status, client timing and provider usage. The terminal inference.measured event records the same evidence. SQLite persists it with the run. An interrupted call has no invented duration. No raw reasoning text is stored.

OpenAI streaming requests include usage via stream_options. LM Studio and generic compatible endpoints receive no additional usage option and may return partial or no usage. All dialects accept reported Chat Completions token counts and nested cached and reasoning counts when present. Actual provider support varies. Model identity is reported only when supplied in the response.

Elapsed time runs from dispatch after DNS through response completion or failure. Streaming time to first token measures the first visible content delta. Client throughput divides reported output tokens by time after that delta for streaming, or by full request time for nonstreaming. Network, buffering and processing delays affect these estimates. Missing counts remain unknown. Cost is a local estimate using input and output counts and the recorded tariff. Cached and reasoning counts are subsets and are not charged again. Separate cached discounts and provider billing adjustments are not supported. Changing a tariff affects future calls only. Totals require complete measurements for each successful sent call. Cancelled and failed calls retain partial observations, which are excluded from complete totals. Currencies remain separate. Request time sums and workflow wall time are displayed independently.

## Review

Use the local fixture test and the production browser test described in [C007.1 review](C007_1_REVIEW.md). For manual acceptance, configure a fixture provider, run Temperature Bench, inspect the three calls and workflow totals, change the tariff and reopen the first run. Verify its original tariff remains. Stop a slow fixture request and inspect the cancelled status. No live inference is required.

## Extension

Add provider usage fields to the adapter's safe whitelist and normalize them in the shared metrics contract. Preserve unknown values and historical snapshots. Extend fixture tests before exposing additional fields. Provider pricing is local configuration and is excluded from portable workflow definitions.
