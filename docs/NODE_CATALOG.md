# Node catalog — initial element library

All listed P0 IDs use version `1.0.0`. Port names are normative for the proposed examples. `?` optional, `*` ordered zero-or-more. UI presets delegate to shared inference service; their own config and validation remain explicit. No fake node output.

| Type ID | Label | Inputs → outputs | Purpose / settings |
|---|---|---|---|
| core.text | Text Input | — → text:text | Editable multiline text; can be named task, fact or opinion. |
| core.prompt | System Prompt | — → text:text | Inline text or local prompt reference; resolved version inspectable. |
| core.provider | Model Provider | — → model:model-ref | Local profile alias; optional supported model overrides; never exposes key. |
| core.profile | Human Profile | — → context:context | Local profile alias, selected named sections. |
| core.read-file | Read File | — → context:context | Authorized local binding to UTF-8 file. |
| core.read-folder | Read Folder | — → context:context | Authorized directory; bounded sorted matching .md/.txt, recursive opt-in. |
| core.llm | LLM Inference | input:text, system:text?, context:context*, memory:messages?, model:model-ref? → response:text | Inline system/model modes or wired; explicit conflict rejection. |
| core.task-decoder | Task Decoder | input:text, context:context*, system:text?, model:model-ref? → task:task | Validated structured task, no actual execution of task. |
| core.interlock | Human Interlock | task:task → approved:task | Pause, edit and approve or reject. |
| core.execute-task | Task Executor | task:task, context:context*, system:text?, model:model-ref? → response:text | LLM text response to approved task in example; no code or tool execution. |
| core.markdown | Markdown Viewer | text:text → — | Render, copy/download; no file overwrite or automatic network. |
| core.save-file | Save File | text:text → receipt:json | Write UTF-8 to authorized file binding; explicit grant/overwrite confirmation. |
| core.to-text | To Text | value:json OR task via separate typed variant (`core.task-text`) → text:text | Deterministic canonical JSON formatting; no implicit coercion. |
| core.context-from-text | Context From Text | text:text → context:context | Explicit adapter; label and source provenance. |
| core.memory | Explicit Messages | — → messages:messages | Editable ordered role/content records; no automatic app history. |
| core.join-text | Join Text | items:text* → text:text | Ordered labelled concatenation; min 1 input; no inference. |

## P0 role components
Common inputs: `input:text`, `context:context*`, `system:text?`, `model:model-ref?`; no memory by default. Common output `response:text` except typed roles below. Config includes editable instructions or wired override, profile binding or wired mode, supported model settings. Labels should be visually distinct and categories searchable. Add at least all roles needed by the three demos; optional role count may be reduced with owner approval.

| Type ID | Label | Behavior |
|---|---|---|
| role.supportive | Supportive Assistant | Ordinary helpful response baseline, not deliberately dishonest. |
| role.logic-auditor | Logic Auditor | Separate claims, premises, contradictions, missing evidence. |
| role.bias-detector | Bias Detector | Possible biases with evidence, alternatives, uncertainty; not psychological diagnosis. |
| role.value-check | Value Check | Compare current action against explicit principles/goals; require at least one context item. |
| role.critic | Critic | Identify specific weaknesses and possible tests. |
| role.synthesizer | Synthesizer | `items:text*` min 1 instead of input:text; compare independent reports, preserve disagreements. |
| role.generator | Generator | `ideas:json` validated array of candidate title/body objects, bounded count; not autonomous. |
| role.judge | Judge | `evaluation:json` validated rubric scores and reasons; compute totals in code; not calibrated by default. |
| role.mutator | Mutator | `input:text` original plus `critique:text`; output revised text, preserve original. |
| role.crossbreed | Crossbreed | `left:text`, `right:text` instead of input; output combined candidate text. |

For role.judge use configurable rubric of named criteria, integer 1–5, each reason, exactly expected IDs; total derived in code. Default illustrative rubric originality/feasibility/impact; never interpret as validated quality. For generator array size 1–5, unique local candidate IDs assigned by application. Provenance records both parents for crossbreed. Structured output validated server-side; malformed response fails, no hidden repair request.

## Edge and UI features, not nodes
Disconnect = enabled flag on edge. Meter = console + node telemetry. Pin = run option/explicit artifact reference. Raw request and output views = every node inspector. Provider credentials = local settings, not secret-bearing wire.

## Later components (not implemented or approved for first slice)
Advocate, Prosecutor and additional custom roles can be presets; deterministic Selector (rank validated evaluations with tie rules), IF/Switch (branch activation), Repeat/Feedback (bounded subgraph), Python (trusted local code), Researcher/Web Search and Fetch Document (explicit network), Tools binding and tool-call executor, Telegram sink and Workflow Input/Output/Invoke. No tool use is implied merely by an OpenAI-compatible provider. See SECURITY and ROADMAP. New nodes require manifest and tests even if they reuse existing inference.

## C002 implemented components

| Component | Inputs → outputs | Configuration |
|---|---|---|
| core.prompt | — → text:text | Editable instructions, copied from library optionally |
| core.provider | — → model:model-ref | Local provider alias binding |
| core.context | — → context:context | Ordered editable documents |
| core.memory | — → messages:messages | Ordered user and assistant messages |
| core.join-text | items:text* → text:text | Required items, joined with blank lines |
| core.context-from-text | text:text → context:context | Explicit text conversion |
| core.llm | input:text, system:text?, context:context*, memory:messages?, model:model-ref? → response:text | Inline system and provider fallbacks |

All use version 1.0.0. Other entries above describe future slices. Prompt presets supply instructions for the shared inference component.

## C002.2 composition

| Component | Inputs → outputs | Behavior |
|---|---|---|
| core.context-from-text | text:text → context:context | Wrap text with label and sensitivity |
| core.merge-context | items:context* → context:context | Concatenate enabled sources in explicit order, retaining duplicates |
| core.context-to-text | context:context → text:text | Serialize full documents as indented JSON |

All are version 1.0.0. Explicit Messages contains user and assistant records. See [Data Protocol](DATA_PROTOCOL.md).
