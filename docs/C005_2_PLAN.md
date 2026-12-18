# C005.2 implementation plan

Owner request approves Component Workshop only. Baseline 165e31d was clean.

The SDK already registers versioned definitions and validates ports, graph configurations and committed outputs. The web library consumes catalog manifests and renders generic controls. SQLite owns local resources and workflow revisions. Unknown components can be retained in drafts and block execution. Existing structured JSON, Boolean and text types cover the comparator.

Add an explicit manifest allowlist for preset fields, a revisioned SQLite preset library and generic library insertion. Presets copy only selected allowed configuration into new instances. Provider references, resource selections, documents and runtime data are excluded. Review text before saving. Register the trusted community comparator through the existing composition root and build a portable two-call example.

Verify deterministic behavior, persistence, invalid input and missing components, production browser interaction and narrow conversation layout. Live inference, installation of extensions, new execution capabilities and C006 remain outside scope.
