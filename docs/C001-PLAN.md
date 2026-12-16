# C001 implementation plan

Deliver the connected Text → LLM → Markdown canvas, registry and typed validation, local provider profiles and encrypted vault, sequential server execution with cancellation and observable persisted events/artifacts, and a production loopback server. A01 covers boot and restart, A02 provider configuration and explicit probe, A03 editing and persistence, A04 validation, A05 streaming, A06 cancellation/recovery, A07 inspection, A08 local security, and A19 dependency boundaries.

Use deterministic local HTTP fixtures and isolated data for tests. Verify clean install, lint, types, unit/integration/architecture, build and production browser behavior. Live inference remains blocked pending owner approval of destination, model, input sensitivity and request limit. Manual trackpad and product acceptance remain with the owner. No C002 features or publication.

The roadmap places raw payload in C002 while START-CODEX and A07 require sanitized payload in C001. Follow the explicit C001 requirement. Portable import/export, partial execution and pins remain outside this slice. Provider connectivity tests are explicit network requests and require the same approval as a run.
