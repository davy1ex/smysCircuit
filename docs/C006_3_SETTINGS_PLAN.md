# C006.3 Settings architecture and preferences

## Scope

Provide a searchable Settings window and a persistent rail entry. Models opens the same Models & Providers page and retains the existing profile editor and trust controls. Global preferences live in a validated, revisioned SQLite record. Workflow and node configuration, browser workspace state and runtime evidence retain their existing owners.

## Settings inventory

| Setting | Scope and default | Existing editor and storage |
|---|---|---|
| Provider endpoint, model, dialect, stream, key and trust | Local provider profile, explicit selection and trust | Models dialog, SQLite providers and encrypted vault |
| Generation fields | Provider defaults unset, local node and connected values override individually | Provider editor, node configuration and parameter wires |
| Request deadline and inactivity | Per provider, 60 seconds each | Provider runtime limits in SQLite |
| Output ceiling | Per provider, unset | Provider runtime limits, applies to effective generation |
| Model calls and active time | Workflow, 20 calls and 300 seconds when absent | Execution budgets in portable workflow |
| Viewport and zoom | Workflow, initial 100% | Canvas and revisioned workflow |
| Follow and overview | Session per canvas, off | Canvas controls |
| Tabs, dock and monitor | Per workspace or workflow | Browser localStorage |
| Node library view, bookmarks and collapsed sections | Browser, preview view and empty lists | Node Library localStorage |
| Knowledge and private selections | Local revisioned resources and explicit node selections | Knowledge library and node editor |
| Component presets | Local named copies of allowed fields | Component Workshop SQLite |
| Prompt presets | Local library | Prompt Library SQLite |

## Decisions and limits

Add installation defaults for interface animation, canvas overview and following, workflow budgets and compatible sampling values. Explicit workflow budgets and node or connected generation values retain priority. Provider output ceilings remain enforced. Unsupported global sampling fields are omitted for the selected dialect with a warning. Capture effective defaults in run snapshots and plan hashes. Existing workflows are never rewritten.

Settings export contains only registered preference overrides. Provider profiles, credentials, trust, resources, workspace state and evidence are excluded. Knowledge privacy remains controlled at selection and transfer time. Storage and About are informational. No extension installation, new provider integration, chat redesign or live inference is included.

## Verification

Test registry validation, revision conflicts, reset, persistence, secret exclusion, precedence and historical snapshots with local fixtures. Exercise production Settings search, editing, restart, reset, Models navigation and existing workflows at 1280 × 800 and 1920 × 1080. Record Node 24 checks and screenshots in the acceptance review. Stop before C006.4.
