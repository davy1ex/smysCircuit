# Persistence

> The schema diagram below describes the early storage baseline. Current migrations and tables are defined in [Store](../apps/server/src/shared/store.ts), [conversation migration](../apps/server/src/shared/conversation-migration.ts) and [workspace migration](../apps/server/src/shared/workspace-migration.ts). The [conversation separation guide](WORKFLOW_CONVERSATION_SEPARATION.md) covers later identities and relationships. Some tables use cascading foreign keys and others use explicit transactional deletion.


## Conversations

See [Workflow and conversation separation](WORKFLOW_CONVERSATION_SEPARATION.md) for graph versions, conversation ownership and migration.


Workflow execution history can be cleared independently of definitions and prompts. See [execution data clearing](EXECUTION_DATA_CLEARING.md) for transaction scope and deletion limitations.

Store in apps/server/src/shared/store.ts opens node:sqlite DatabaseSync in a dedicated directory. It enforces directory ownership and mode, uses an instance PID lock, enables WAL and foreign keys, and creates a separate 32-byte vault.key. The default directory is ~/.thinking-circuits. Back up the entire stopped directory together with its key.

## Schema

```mermaid
erDiagram
  workflows ||--o{ provider_bindings : workflow_id
  providers ||--o{ provider_bindings : provider_id
  providers ||--o| provider_trust : provider_id
  workflows ||--o{ pins : workflow_id
  runs ||--o{ pins : run_id
  runs ||--o{ artifacts : run_id
  runs ||--o{ events : run_id
  workflows {
    text id PK
    integer revision
    text definition
  }
  providers {
    text id PK
    text alias UK
    text endpoint
    text model
    integer stream
    integer revision
    text secret
  }
  provider_trust {
    text provider_id PK,FK
    text endpoint
  }
  provider_bindings {
    text workflow_id PK,FK
    text alias PK
    text provider_id FK
  }
  provider_probes {
    text id PK
    text provider_id
    integer revision
    integer calls
    text status
    text at
  }
  runs {
    text id PK
    text workflow_id
    text status
    text snapshot
    text body
  }
  artifacts {
    text id PK
    text run_id FK
    text node_id
    text port
    text body
  }
  events {
    text run_id PK,FK
    integer seq PK
    text body
  }
  pins {
    text workflow_id PK,FK
    text node_id PK
    text run_id FK
  }
  prompts {
    text id PK
    text name
    text content
    integer revision
    integer builtin
  }
  migrations {
    integer version PK
  }
```

All declared relationships above are SQLite foreign keys. runs.workflow_id and provider_probes.provider_id are logical references without foreign keys. Prompts are independent. Attempts are JSON inside runs.body. Snapshots contain definition and safe binding/provider metadata. Events and artifacts also contain JSON bodies. There is no separate viewport table.

Workflow updates compare revisions in server.ts and increment the stored revision. Binding changes can share a transaction with graph updates. Run insertion and artifact commitment use Store.transaction; individual event and status writes outside those transactions are possible. SqliteRunRepository implements the execution repository. Prompt and provider revisions are handled by their respective modules.

## Migration and recovery

Startup uses CREATE TABLE IF NOT EXISTS and inserts markers 1 and 2. These markers do not implement a general ordered migration runner. The context migration in workflows/domain/graph.ts transforms legacy node config on read and writes the new form on save. The engine converts historical string context during delivery without changing history. Startup marks unfinished runs and probes interrupted. No inference resumes automatically.

Schema evolution uses explicit migrations and needs upgrade tests and backups. CREATE IF NOT EXISTS cannot alter existing columns. There are no cascading deletes. The workflow deletion route explicitly removes that workflow’s pins, events, artifacts, runs and provider bindings in one transaction. It rejects active runs and stale revisions. Lock recovery relies on PID liveness, so PID reuse can require operator investigation. Runs and event history grow until the data directory is managed externally.

Browser reload retains database records, pins and prompts. Browser localStorage retains open tab IDs and the active ID. Viewports are saved in the workflow definition. Server restart retains them and interrupts active work. Portable export and import contain only the definition, including literal text and layout. Import creates a new local ID without bindings, pins or history. Workflow duplication creates a new identity and copies the definition and validated local provider mappings. It omits runs, artifacts and pins. Shared provider and prompt records survive deletion. Node clipboard fragments carry definitions and internal edges only.

The startup seed marker 3 prevents recreating the initial workflow after the user deletes the last workflow. It changes no table shape.

## C003 interaction storage

Migration 4 adds the interactions table and a unique pending-request index per run. Each row stores the request, action evidence and frozen continuation. The run snapshot remains in runs. Acceptance and artifact commitment share a transaction. Waiting runs survive restart. Active runs are interrupted without replay.

## C003.5.3 provider limits

Migration 6 adds nullable providers.runtime_limits as JSON. Existing rows retain their identity and revision and resolve to 60 seconds total, 60 seconds inactivity and no explicit token limit. Saving a profile writes validated limits and advances its revision. An older client that omits limits on update preserves them. Existing run history remains unchanged. A pre-migration waiting snapshot uses legacy defaults when delivered. Limits and local provider records remain outside portable workflow definitions.

## C003.10

Loop progress, invocation identities and active elapsed time are stored in the existing run JSON. Artifacts retain UUIDs and iteration provenance. Pending interaction continuation stores the body position and resumes the frozen snapshot. Existing SQLite tables and historical rows remain compatible. See [Conditional execution](CONDITIONAL_EXECUTION.md).
