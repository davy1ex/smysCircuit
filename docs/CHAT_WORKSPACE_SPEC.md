# Chat Workspace specification

> This is the original owner interview and planning record. For delivered CW and C008 capabilities and remaining scope, use the [current roadmap](ROADMAP.md) and [inventory](FEATURE_MATRIX.md).


## Conversation storage

See [Workflow and conversation separation](WORKFLOW_CONVERSATION_SEPARATION.md) for current branching, version selection and review instructions.


## Owner priorities

The owner wants SMYS Circuits to support daily discussions, YouTube scripts, research, returning to earlier work, and reading authorized notes and projects.

The confirmed priorities, in order, are

1. Context control, branching from a message and selective transfer.
2. Agreed, editable Markdown artifacts shared between conversations.
3. Web search with parameters, sources and filters.
4. Search across the owner's conversations and knowledge.

Voice dictation and speech playback have low priority and are in the backlog. They are excluded from first-release acceptance.

## Confirmed needs

- Discuss ideas freely with an assistant that identifies contradictions promptly.
- Develop a script from an agreed outline through individual sections to a complete draft. Save the agreed result in an editable file for the next conversation.
- Stop generation and give immediate feedback. Removing a response or part of it is a separate operation. Removed material must not return through summaries or indexes.
- Branch at a message, continue independently or return reviewed, editable conclusions. Transfer only selected fragments. Review and edit any Markdown compression before transfer.
- Keep chat history, personal profiles, retrieved documents and artifacts distinct. Enable personal contexts independently and select a writing style manually.
- Offer an ephemeral chat that does not appear in local history after closing. Provider and diagnostic retention require separate decisions.
- Search with natural-language overrides such as “search Reddit for the last two years”. Show effective parameters, queries, visited sources and linked evidence in the answer.
- Read only authorized notes and projects. Changes require separate approval. Track source, status, date and superseded decisions.
- Keep context inspection available from chat, including sources and token estimates. Show unavailable provider measurements honestly.

## Delivery sequence

| Slice | Direction | Status |
| --- | --- | --- |
| CW.1 | Daily chat with streaming, Stop, follow-up, persistent history, existing model settings and recovery | Implemented for owner review |
| CW.1.1 | Separate provider reasoning when supplied, live generation status and composer context visibility | Implemented for owner review |
| CW.1.2 | Direct chat entry, per-message context selection, Knowledge and bounded individual turns | Implemented for owner review |
| CW.2 | Branches, selective transfer, context inspection and reviewed compression | Implemented for owner review |
| CW.3 | Editable, versioned Markdown artifacts and explicit agreement | Implemented for owner review |
| CW.4 | Early C008.1 search integration with visible sources and text overrides | Partial via C008.1 |
| CW.5 | Search across conversations and authorized knowledge, with provenance | Proposed |
| CW.6 | Real-work evaluation and a week of friction notes | Proposed |

The remaining undelivered boundaries are planning labels. Their precise scope requires owner approval. Voice features remain in the backlog and outside first-release acceptance. See [CW.1.1 review](CW_1_1_REVIEW.md) and [CW.1.2 review](CW_1_2_REVIEW.md).

## Dependencies and open decisions

C007 supplies inference and context measurements. C008.1 should define bounded search and retrieval, source identity, platform and date filters, and evidence display. C009 supplies separately authorized tool and project access. C010 depends on authorized side effects and durable budgets.

Open decisions include partial deletion after material has entered summaries or indexes, context display and editing, retention and revocation of project access, file locations, publication approval, search defaults and costs, Reddit and YouTube transcript access, model switching, attachments, and the first-release success threshold. A week of real tasks and reasons for returning to another chat can inform acceptance.

## Source

Owner interview supplied as CHAT_WORKSPACE_SPEC.md, with the subsequent owner priority clarification. The interview describes needs and recommendations. Repository evidence is recorded in [the CW.1 audit](CW_1_REVIEW.md).

## CW.3 implementation

[Markdown artifacts and versioning](MARKDOWN_ARTIFACTS.md) describes the local document store, explicit context pins, review and graph operations. CW.4 remains outside this slice.

## Document Workspace acceptance

The owner interview's outline workflow is covered by the [Document Workspace guide](CW_3_DOCUMENT_WORKSPACE.md). It documents the current revision store, editable Markdown working files, explicit import and remaining synchronization limits.

## C008.1 research

[Web research](WEB_RESEARCH.md) adds an opt-in composer control using the registered search and inspection nodes. Each turn displays effective filters and requires plan authorization.
