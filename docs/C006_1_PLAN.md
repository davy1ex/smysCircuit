# C006.1 implementation and review

## User path

Choose Workflows, search or filter favorites, and open a project card. Opening an existing ID focuses its tab. Use the star and card menu for management. New creates an empty circuit. Templates opens the existing example catalog until C006.2.

## Scope and constraints

Reuse the existing editor, registry, execution engine and tab state. Add local project metadata and a bounded geometry-only projection. Preserve legacy workflow JSON, IDs, revisions and runs. Keep viewport writes independent of content modification time. Instantiate existing Knowledge examples in one SQLite transaction. No live inference, template gallery redesign, provider changes or release work.

## Verification

Exercise migration, duplicate naming and isolation, rollback, private projection data, metadata persistence and viewport behavior with isolated SQLite tests. Exercise production browser navigation, keyboard actions and management at 1280 × 800 and 1920 × 1080 with 0, 6, 30 and 100 projects. Compare with [the audit](C006_LIBRARY_AUDIT.md). Run repository checks on Node 24 and record limitations and owner review steps.
