# Decision register

Product direction grounded in owner discussion; implementation choices below are proposed defaults, not approved by implication. Change via dated ADR when needed.

| ID | Decision | Status / rationale |
|---|---|---|
| D001 | New repository, no idea-board domain migration | Owner requested; retain prior project as technical reference. |
| D002 | Observable graph, explicit context, output sinks and editable human profile | Owner direction. |
| D003 | Source extension contract and community nodes from start | Owner direction; manual registration first is proposed. |
| D004 | TypeScript/React Flow/Fastify/SQLite; FSD | Proposed reuse of prior stack/patterns. |
| D005 | Sequential DAG, one active run, bounded calls | Proposed to avoid prior async races; nonlinear graph not parallel runtime. |
| D006 | Node-only vs ancestor vs replay modes, immutable artifacts | Proposed explicit semantics. |
| D007 | Separate local profile alias and wire model ref; encrypted secrets | Proposed privacy-preserving design. |
| D008 | No automatic profile injection, explicit cloud consent | Proposed interpretation of user-owned context. |
| D009 | Human gate durable, no network held | Proposed; holds logical active slot in v1. |
| D010 | Python, IF, Repeat, web search, tools, Telegram later | Proposed scope choice; owner has expressed interest, not rejection. |
| D011 | SMYS Circuits / MIT target | Provisional name; license holder and publication approval pending. |
| D012 | C001–C005 and three demo cases | Proposed delivery sequence, not a 24h guarantee. |
| D013 | Generic renderer + optional reviewed custom renderer | Proposed extensibility tradeoff. |
| D014 | Explicit wire enable flag; typed ports; no numeric key modes | Proposed simplification of wire interaction; keyboard mapping open. |

| D015 | Dark neon instrument-bench default theme | Owner visual direction; exact palette and token mapping proposed, subject to manual review. |

Open decisions: final name; actual provider(s)/live budget; profile storage path and file root UX; final keyboard mapping; retention defaults; exact prompt editing experience; whether to prioritize extra role presets vs optional Python/search after core; copyright holder; publication channel and license approval. Resolve when material to active slice, not all before bootstrapping.

## D016 — Structured bounded feedback

C003.10 retains the registry executor and DAG validation. Disjoint loop scopes are collapsed for outer scheduling, with explicit state and Boolean references. Routing commits only the selected branch. Iteration IDs and durable human actions share the existing run repository. The limits and compatibility rules are specified in [Conditional execution](CONDITIONAL_EXECUTION.md).
