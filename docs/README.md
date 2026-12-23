# Documentation map

Start here for the current project state. The code and tests linked from these documents establish implementation evidence. Historical reports describe their own checkpoints.

| Question | Current source |
|---|---|
| How do I hand off project context? | [Project context](PROJECT_CONTEXT.md) |
| What are we building and for whom? | [Product vision](PRD.md) |
| How does the platform work? | [Architecture](ARCHITECTURE.md), [execution](EXECUTION.md), [data protocol](DATA_PROTOCOL.md), [persistence](PERSISTENCE.md) |
| Where are pipeline and chat responsibilities coupled? | [Pipeline-first architecture audit](PIPELINE_FIRST_ARCHITECTURE_AUDIT.md) |
| How is conversation preparation isolated? | [Conversation preparation](CONVERSATION_PREPARATION.md) |
| How are runs admitted and bounded? | [Server run policy](RUN_POLICY.md) |
| What boundaries are defined for Pipeline, Run, View and Conversation? | [Pipeline-first contracts](PIPELINE_FIRST_CONTRACTS.md) |
| What did the final compatibility review establish? | [Pipeline-first final review](PIPELINE_FIRST_FINAL_REVIEW.md) |
| How are Conversation graphs recognized and reconstructed? | [Conversation preparation and graph modules](CONVERSATION_PREPARATION.md) |
| How are Knowledge, document versions and research selected? | [Explicit source selection](SOURCE_SELECTION.md) |
| What actually exists? | [Feature inventory](FEATURE_MATRIX.md), [status and verification](STATUS.md) |
| Why was it designed this way? | [Decision register](DECISIONS.md), [architecture audit](ARCHITECTURE_AUDIT.md) |
| What comes next? | [Roadmap](ROADMAP.md), [deferred backlog](BACKLOG.md), [technical debt](TECHNICAL_DEBT.md) |
| How do I operate it? | [Quick Start](../QUICKSTART.md), [operator guide](OPERATOR_GUIDE.md), [demonstrations](WORKFLOW_DEMOS.md) |
| How do I extend it? | [Workflow authoring](WORKFLOW_AUTHORING.md), [node catalog](NODE_CATALOG.md), [component contract](COMPONENT_CONTRACT.md), [development guide](COMPONENT_DEVELOPMENT.md) |
| How do chat, documents and research work? | [Conversation separation](WORKFLOW_CONVERSATION_SEPARATION.md), [graph-driven chat](GRAPH_DRIVEN_CHAT.md), [document workspace](CW_3_DOCUMENT_WORKSPACE.md), [Knowledge](PERSONAL_KNOWLEDGE.md), [model-driven research](MODEL_DRIVEN_RESEARCH.md) |
| How do I verify a change? | [Testing](TESTING.md), [acceptance](ACCEPTANCE.md), [security](SECURITY.md) |

## Historical records

Slice plans, reviews and older requirements retain their original scope. [PRD history](PRD_HISTORY.md) and [roadmap history](ROADMAP_HISTORY.md) preserve earlier proposals. C006–C008 and CW reports are linked from the current roadmap and status. A report marked implemented for owner review does not establish owner acceptance.

---


## Getting started

- [Quick Start](../QUICKSTART.md) and [operator guide](OPERATOR_GUIDE.md)
- [Settings and preferences](SETTINGS.md) and [provider and inference configuration](INFERENCE_CONFIGURATION.md)
- [Demonstration workflows](WORKFLOW_DEMOS.md) and [first-run usability review](C005_3_USABILITY.md)

## Workflow authors

- [Workflow authoring](WORKFLOW_AUTHORING.md), [format](WORKFLOW_FORMAT.md) and [node catalog](NODE_CATALOG.md)
- [Operator workspace](INTERACTIVE_WORKSPACE.md) and [graph navigation](GRAPH_NAVIGATION.md)
- [Personal knowledge](PERSONAL_KNOWLEDGE.md) and [programmable conversations](PROGRAMMABLE_CONVERSATIONS.md)
- [Conditional execution](CONDITIONAL_EXECUTION.md) and [human interaction](HUMAN_INTERACTION.md)

## Developers and coding agents

- [Repository instructions](../AGENTS.md) and [architecture](ARCHITECTURE.md)
- [Data protocol](DATA_PROTOCOL.md), [execution](EXECUTION.md) and [state management](STATE_MANAGEMENT.md)
- [Component contract](COMPONENT_CONTRACT.md) and [development guide](COMPONENT_DEVELOPMENT.md)
- [Testing](TESTING.md) and [acceptance](ACCEPTANCE.md)

## Project information

- [Security and privacy](../SECURITY.md), [publication audit](PUBLICATION_SECURITY.md) and [third-party notices](../THIRD_PARTY_NOTICES.md)
- [Roadmap](ROADMAP.md), [status](STATUS.md) and [technical debt](TECHNICAL_DEBT.md)
- [Contributing](../CONTRIBUTING.md)
- [Public roadmap](PUBLIC_ROADMAP.md) and [interface walkthrough](PUBLIC_SCREENSHOTS.md)
- [Release review](C006_5_RELEASE_REVIEW.md), [release notes](C006_5_RELEASE_NOTES.md) and [manual acceptance](C006_5_ACCEPTANCE.md)

## Component Workshop

[Component Workshop](COMPONENT_WORKSHOP.md) covers local presets, the reference extension and review steps.

## Conversation workspace

[CW.2.3 usage and acceptance](CW_2_3_REVIEW.md) covers project navigation, conversation lifecycle, response evidence and local storage.

[Document Workspace](CW_3_DOCUMENT_WORKSPACE.md) covers the CW.3 editor, external Markdown working files and acceptance procedure.

[Standalone Researcher](RESEARCHER.md) · [Web research](WEB_RESEARCH.md) · [Model-driven research](MODEL_DRIVEN_RESEARCH.md)
