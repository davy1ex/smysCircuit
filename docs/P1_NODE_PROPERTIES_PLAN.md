# Node properties P1 implementation plan

Owner approved the P1 findings in [the audit](NODE_PROPERTIES_UX_AUDIT.md). Scope is frontend presentation and shared read-only projection, with existing graph edits and autosave. Preserve execution, wire and persistence contracts, provider authorization and human actions. Leave P2/P3 and C006 untouched.

1. Project current manifest, ordered enabled and disabled edges, loop scopes and matching recorded evidence. Use the same summaries in Inspect and Focus, with explicit current configuration and fallback disclosures.
2. Explain configuration-free and human nodes, and show bounded structured inference previews with existing privacy controls.
3. Preserve effective legacy operator controls when the first exposure is edited. Keep explicit arrays authoritative.
4. Verify projection and exposure cases, production browser scenarios and persistence. Capture before/after evidence and record actual results. Stop for owner acceptance.

Open implementation choice: materialize the currently effective legacy exposures in the same graph edit as the first explicit change. The existing portable exposure format supports this without migration.
