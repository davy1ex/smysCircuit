# C003.5 implementation plan

Owner scope is the supplied C003.5 request. Acceptance checks are OP-01 through OP-08 in ACCEPTANCE.md.

1. C003.5a adds shared expanded text and Markdown surfaces, preserving autosave and the existing single-use human actions. Render Markdown with GFM and KaTeX, with HTML and remote media disabled.
2. C003.5b adds manifest-declared operator controls and optional portable per-node exposure settings. Keep presentation per workflow tab, reuse the existing graph, run subscription, actions and persistence, and keep human requests accessible regardless of exposure.
3. C003.5c configures the seven operator demonstrations, retains Context Laboratory as a diagnostic, and records browser evidence and acceptance instructions.

Verify with deterministic unit, integration and production browser tests, clean install, lint, typecheck, build and regression tests. No live inference, new execution capabilities, Monitor Mode, or C004 work. Historical results remain scoped to the selected run. The browser stores presentation preferences alongside existing workspace preferences.
