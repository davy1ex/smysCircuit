# Execution UX refinement plan

## Scope

Add debounced, revision-aware persistence and run the latest editor state on explicit Run. Keep the existing canvas, component contracts, execution engine, cancellation and call limits. Trust external destinations during provider configuration. Routine runs use configured trusted destinations without a repeated consent dialog. Preserve stronger gates for future sensitive transfers and side effects.

## Verification

Exercise immediate and repeated runs, delayed saves, reload, conflicts, failed saves, keyboard shortcuts, immutable snapshots and external destination trust using isolated local fixtures. Run lint, typecheck, unit, integration, architecture, build and production browser checks. No live inference or publication.

## Decisions

Serialize saves in the editor and retain unsaved edits after failure. Resolve revision conflicts explicitly by reloading or keeping local edits against the latest revision. Run uses the existing plan hash and bounded call count. External trust is bound to the normalized endpoint and is invalidated on destination change.
