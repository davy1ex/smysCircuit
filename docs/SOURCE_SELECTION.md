# Explicit source selection

## Use

In the canvas, add **Human Profile**, **Local Text File** or **Markdown Artifact Version**. Select the local resource and, for a profile, the section. Set the private-source option when required. For a Markdown artifact, enter the document ID and revision. Connect the Context output to an inference input or Merge Context. A disconnected source contributes nothing to the request.

In a supported Conversation, use **Context → Select Knowledge** for profiles and files. Attach a Markdown version from Document Workspace. The attachment pins that version to the conversation. Updating a document creates a new revision and requires an explicit attachment update. Detach removes it from the next turn. Selecting a private source enables local use. A remote model requires separate approval for the reviewed plan.

For **Chat with Search**, enable Web research and review the domain, dates and limits. Turning it off disables the connected search branch for that turn. Model-driven research has its own Off, Manual and model selection controls within the saved graph's limits. Review the search authorization before starting. The ordinary **Web Research** graph uses its configured search and inspection nodes directly.

## Responsibilities

| Boundary | Behavior |
|---|---|
| [Canvas source controls](../apps/web/src/shared/knowledge-source/index.tsx) | Edit the saved node configuration and show local resource availability. |
| [Conversation controls](../apps/web/src/features/node-focus/daily-chat-composer.tsx) | Keep explicit selections per chat, show a local preview and submit turn scope. [Document Workspace](../apps/web/src/features/node-focus/document-workspace/index.tsx) attaches the selected revision. |
| [Selection helpers](../packages/contracts/src/knowledge-selection.ts) | Map selections to the existing registered source configurations and Context fields. Browser previews compute hashes locally. |
| [Conversation preparation](../apps/server/src/modules/execution/application/conversation-continuation.ts) | Apply research settings and add selected source nodes to a cloned turn snapshot. [Workspace preparation](../apps/server/src/modules/chat-workspace/service.ts) checks document pins against the current conversation. |
| [Knowledge library](../apps/server/src/modules/knowledge/infrastructure/library.ts) | Resolve current profile sections and files, enforce private selection and retain revision and sensitivity. [Markdown library](../apps/server/src/modules/markdown-artifacts/library.ts) resolves the exact immutable version. |
| [Registry executor](../apps/server/src/modules/execution/application/engine.ts) | Validate and hash the plan, enforce separate private-transfer and web authorization, count bounded calls and record source evidence. Ordinary graphs use this same path. |

The [research selection helper](../packages/contracts/src/research-selection.ts) configures the recognized connected branch, including renamed branch nodes. Its off state leaves other graph configuration intact. Historical temporary additions remain readable through [snapshot reconstruction](../packages/contracts/src/chat-snapshots.ts). Preparation leaves the saved definition unchanged.

Opening controls and previewing sources use local data. Search settings inspection reads local configuration. Network readiness checks, searches, page reads and inference belong to explicitly authorized execution. Private inputs cannot be sent to web search. Source text remains untrusted data.

Search settings become editable after their initial local load. This prevents a late settings response from replacing a newly entered endpoint or selection.

## Verification and limits

[Source parity tests](../tests/integration/source-selection.test.ts) compare actual ordinary and chat Context outputs with the browser preview, including hashes, sensitivity and provenance. They check private selection and transfer denial, private search rejection, disabled search, stale detached pins and historical snapshots. [Document tests](../tests/integration/markdown-artifacts.test.ts) cover pinned versions and restart. [Research tests](../tests/integration/research.test.ts) cover consent, off paths, evidence and cancellation. [Model research tests](../tests/integration/model-research.test.ts) cover bounded tool selection.

For manual review, open a local profile or file, connect it on the canvas and inspect Context. Select the same source in a Conversation. Attach a document version, create a newer revision and verify the pin remains on the original until explicitly updated. Detach it and verify an older plan is rejected. Inspect a recorded research run and its sources. Use local fixtures for execution checks unless the owner separately approves live calls.

Source previews are advisory. The server resolves resources again when planning and starting. Profile and file references follow the current local revision; document pins retain an exact version. Local resource data and historical evidence can contain private plaintext.
