# Provider runtime limit diagnosis

## Confirmed evidence

The local SQLite database was inspected read-only. No credentials, prompts or model reasoning are included in this report.

- Genesis Machine at 09:48 used provider revision 2 with a 60-second request deadline and 60-second inactivity limit. Its recorded `REQUEST_DEADLINE` was 60,096 ms. The user has since changed the settings.
- Intellectual Department at 14:59:19–15:00:18 used revision 5 with a 600-second deadline and 180-second inactivity limit. It stopped after 58,937 ms with `Stream exceeds 1 MiB`. Its recorded failure was on Advocate. The supplied `thinking-circuits-fragment` text is a canvas fragment and does not establish a Director inference failure.
- A separate Intellectual Department run at 14:47–14:52 used 600/180-second provider limits and reached the workflow's 300-second active execution budget. This budget is independent of each request deadline.

The old stream limit counted all received bytes, including SSE framing and reasoning deltas. The historical record does not contain a breakdown of those bytes. The latest disconnect is consistent with the application closing the request on its transport limit. The provider log alone cannot establish the cause.

## Correction

Streaming now allows up to 16 MiB of received data, with a 1 MiB limit per SSE frame and a 256 KiB visible-output limit. The larger transport allowance accommodates incremental framing and unexposed reasoning. The nonstream response limit remains 1 MiB. All limits remain finite. Stream size failures have a distinct diagnostic code and report received and allowed bytes. Active workflow budget exhaustion remains separate from operator cancellation.

The runtime still enforces the hard request deadline and streaming inactivity independently. New and legacy profiles default to 60 seconds for each. Profile edits apply to later runs. An already captured profile remains immutable, and a changed revision is rejected before dispatch. Browser subscriptions do not own execution.

New attempts and `request.sent` events record `requestRuntime` with effective time and byte limits. Provider failure diagnostics also contain these values. Older records retain their original evidence.

## Review

1. Open **Models & Providers**, select the profile and inspect **Runtime limits**. Save any intended changes.
2. Open **Execution budgets** in the workflow actions to inspect the separate active-time limit.
3. Inspect a recorded inference's **Execution** or **Raw** tab for `requestRuntime`. Check the terminal diagnostic for `REQUEST_DEADLINE`, `STREAM_INACTIVITY`, `STREAM_LIMIT` or `ACTIVE_BUDGET`.
4. With an isolated deterministic provider fixture, keep a stream open, reload the browser and verify that the same run completes without another request. A live provider run requires owner approval.

The loopback fixture tests cover streams exceeding the old byte cap, finite transport and frame limits, virtual long-running streams, profile changes and browser reload. No live inference or probe was performed. A stream can still reach any configured time limit or the documented byte limits.

## Intellectual Department active-time correction

A later run reached 300,007 ms with `ACTIVE_BUDGET` during the fifth call. Four calls had completed. The saved definition had no explicit budget and inherited the 300-second default. The 600/180-second provider settings were still in effect.

The portable Intellectual Department example now specifies 1,800 active seconds and 20 maximum calls. This allows more time for its six sequential inference calls while retaining a finite budget. The general default remains 300 seconds. A workflow can still reach its budget before all calls complete.

The local saved workflow involved in the incident was updated through the revisioned workflow API to 1,800 active seconds. Only the budget changed. No run was started. Historical runs retain their original snapshots. Other saved workflows keep their existing budgets.

An active-time exhaustion alert now opens the budget editor directly in Graph mode. Inspect **Workflow actions → Execution budgets** to change the value for any workflow. Reload an open editor if it reports a revision conflict after an external update.

## Genesis Machine active-time correction

The later Genesis Machine run reached 300,009 ms during the fourth inference call. Its snapshot had no explicit workflow budget and retained provider limits of 600/180 seconds. The eight-call portable example and its generator now specify a 3,600-second active-time budget. The affected saved workflow was updated through the revisioned local API, changing only its budget. No inference was started.

Monitor Mode now offers **Open Graph and edit budget** after active-time exhaustion. The action switches to Graph and opens the existing budget editor. The general default remains 300 seconds, and the 3,600-second maximum still applies. Eight slow calls can exceed even one hour.
