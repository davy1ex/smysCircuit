# Node properties P1 review

**Implemented · owner acceptance pending.** This slice addresses the five P1 findings in the [node properties audit](NODE_PROPERTIES_UX_AUDIT.md). P2 and P3 remain open.

## Changes

- Inspect and Node Focus share a read-only projection of the current manifest, graph connections and loop scope. Inputs distinguish enabled sources, disabled wires, missing inputs and local fallbacks. Multiple sources follow wire order. Output destinations and loop feedback are visible.
- Configuration-free cards show their purpose. Loop State also identifies its initial source and bounded scope. Human message identifies its specification as the source of tasks and actions, with display settings kept in the existing editors.
- LLM Inference identifies connected inputs and exposes the saved fallback on demand. Advanced generation settings remain collapsed.
- Structured Inference shows a bounded JSON preview after commitment. Existing private-value handling and recorded evidence disclosures remain in place.
- The first legacy exposure edit retains the effective defaults on other nodes. Explicit arrays, including empty arrays, remain authoritative.

## Removed duplication

Node Focus no longer repeats parameter connection messages already listed in the shared connection summary. Empty configuration surfaces now show purpose and connection information. Canvas and detailed editors retain their distinct roles and use the same configuration update and autosave path.

## Evidence

Production captures use an isolated database and local deterministic provider fixture. Before images come from the production audit of `d9c9ccb`. After images use the P1 production build at 1440 × 900.

| Before | After |
|---|---|
| [State Inspect](images/node-properties-p1/before-02-state-inspect.png) | [State Inspect](images/node-properties-p1/01-state-inspect.png) |
| [State Focus](images/node-properties-p1/before-03-state-focus.png) | [State Focus](images/node-properties-p1/02-state-focus.png) |
| [Human Inspect](images/node-properties-p1/before-01-human-inspect.png) | [Human Inspect](images/node-properties-p1/07-human-inspect.png) |
| [Connected system](images/node-properties-p1/before-13-connected-system.png) | [Connected fallback](images/node-properties-p1/04-connected-inspect.png) |
| [Viewer Inspect](images/node-properties-p1/before-09-viewer-inspect.png) | [Viewer Inspect](images/node-properties-p1/08-viewer-inspect.png) |

[Human Focus](images/node-properties-p1/03-human-focus.png) shows the same specification and display settings. [Committed structured result](images/node-properties-p1/05-structured-committed.png) and [failed structured result](images/node-properties-p1/06-structured-failed.png) show the local fixture outcomes.

## Decisions and limits

The projection reads existing definitions and matching attempt identity. It does not resolve or execute inputs. Run snapshots remain separate disclosures. Legacy defaults are materialized in the same graph edit as the first exposure change, using the existing portable exposure format. This preserves current controls without a schema migration. Explicit exposure choices are left unchanged.

The preview is limited to 2,000 JSON characters on the card. Open Focus or Results for complete recorded values. Private values require disclosure. Loop execution, provider precedence, human actions and runtime authorization remain unchanged. The shared field editor uses single-line inputs for short text fields. Layout dimensions and port positions are unchanged.

P2 remains open for compact field design beyond short text, operator result filtering and status controls, schema metadata completeness, invalid JSON draft recovery, loop result selection and Conversation Viewer layout in Focus. P3 remains open for conditional port descriptions. See the [audit](NODE_PROPERTIES_UX_AUDIT.md) for details.

## Verification and owner review

See [Status](STATUS.md) for actual commands and results and [Acceptance](ACCEPTANCE.md#node-properties-p1-owner-review) for the manual walkthrough. No live inference or provider probes were performed. Physical trackpad behavior and owner acceptance remain pending.

For review, run `npm run build` and `npm start`, then open the local workspace at the address printed by the server. Open Chat Reconstructed and select Conversation state. Use Inspect and Node Focus to compare the sources and loop scope. See the [Operator Guide](OPERATOR_GUIDE.md#node-properties-and-connections) for fallback and exposure controls.
