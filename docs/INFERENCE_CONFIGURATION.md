# Inference configuration

## Runtime limits

Open **Models & Providers** and select a profile to edit its request deadline and stream inactivity limits. Both default to 60 seconds for new and legacy profiles. Workflow active time is configured separately under **Execution budgets**. See the [runtime diagnosis](RUNTIME_LIMIT_DIAGNOSIS.md) for effective limits, evidence and review steps.

## API audit

The adapter posts to the configured base URL plus `/chat/completions`. Documentation reviewed 2026-12-17

- [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)
- [LM Studio OpenAI-compatible Chat Completions](https://lmstudio.ai/docs/developer/openai-compat/chat-completions)
- [vLLM v0.34.0 OpenAI-compatible server](https://docs.vllm.ai/en/v0.34.0/serving/online_serving/openai_compatible_server/)

LM Studio's native REST chat endpoint has a different contract and is not used. vLLM documents additional JSON fields and may apply a model's generation_config.json. OpenAI documents model-specific restrictions, including the incompatibility of max_tokens with o-series models. No endpoint is probed.

| Setting | Application values | OpenAI | LM Studio | vLLM | Generic |
|---|---|---|---|---|---|
| temperature | 0–2 | temperature | temperature | temperature | assumed |
| top_p | 0–1 | top_p | top_p | top_p | assumed |
| top_k | integer ≥1 | rejected | top_k | top_k | rejected |
| min_p | 0–1 | rejected | unknown, rejected | min_p | rejected |
| seed | integer 0–2147483647 | seed | seed | seed | assumed |
| frequency_penalty | −2–2 | frequency_penalty | frequency_penalty | frequency_penalty | assumed |
| presence_penalty | −2–2 | presence_penalty | presence_penalty | presence_penalty | assumed |
| repetition_penalty | greater than 0 through 10 | rejected | repeat_penalty | repetition_penalty | rejected |
| maxOutputTokens | integer 1–131072 | max_completion_tokens | max_tokens | max_tokens | assumed max_tokens |
| stop | 1–4 nonempty strings | stop | stop | stop | assumed |
| include_stop_str_in_output | Boolean | rejected | rejected | include_stop_str_in_output | rejected |
| reasoning_effort | low, medium, high | include_stop_str_in_output | Boolean | rejected | rejected | include_stop_str_in_output | rejected |
| reasoning_effort | unknown, rejected | unknown, rejected | rejected |

The matrix describes fields this application permits, based on the referenced APIs. Generic support is an assumption. The LM Studio compatibility page does not list min_p or reasoning_effort. The repeat_penalty mapping uses the LM Studio repetition control. Frequency and presence penalties retain their own meanings. The app deliberately excludes special values such as top_k = −1. Other reasoning controls, logit bias and arbitrary body overrides are unavailable.

Select the dialect manually in Providers. The optional conservative OpenAI reasoning policy rejects temperature, top_p, frequency/presence penalties and stop. Actual model support varies, including effort values and seed. Provider errors are surfaced without retries. A successful response proves transmission, not application of a setting.

## Resolution and evidence

Fields are resolved individually in this order

1. Provider defaults remain implicit.
2. The legacy runtime maximum output token value, then explicit profile generation defaults.
3. Explicit local LLM settings.
4. Connected configuration fields.

The legacy maximum output token setting also sets a ceiling. A higher effective value is rejected. Missing fields inherit the lower level. Disconnecting or disabling a wire restores local/profile values on the next run. Invalid or unsupported configured values fail before transmission. Zero remains explicit. Runtime deadlines and inactivity limits remain separate from generation settings.

The engine stores the resolved generation, field sources, warnings, provider snapshot and transmitted request in the attempt. Historical inspection reads that evidence. The request body is restricted to known generation fields plus the existing model, stream and messages. Fixed seeds and low temperature do not guarantee identical results across hardware, model revisions, providers or backend configurations.

## Extension

Register versioned schemas in the shared data registry, declare typed ports and validated config in a source component, and use the existing inference service. Extend the explicit capability mapping and request whitelist together with deterministic tests. Add a field editor and documentation for any new value representation. Never pass arbitrary request bodies through the service.

## Parameter inputs

Sampling Settings declares optional numeric inputs for each sampling field. Inference Settings declares numeric maximum output tokens and a Boolean vLLM stop-string inclusion option. Open Node Focus and expand **Expose parameter inputs**. Connect Number or Boolean sources to the resulting handles. The receiving component validates the value against the parameter schema, including integer constraints. Disabled wires use the local value. Removing exposure removes its wires after confirmation. Exposure and wires are portable.

The manifest's parameterPorts declares stable IDs, field paths and exact types. manifestForNode adds only exposed ports to the existing manifest. The component reads committed input artifacts and validates the merged settings. This mechanism currently covers the two settings components. String lists and reasoning effort remain ordinary widgets. Operator Dock controls for numeric, Boolean and settings fields can be exposed explicitly and are never shown by default.

## Temperature Bench

Open **New → Temperature Bench**, select the existing provider on Shared provider, and wait for Saved. Each Number controls one Sampling Settings component through an exposed temperature input. Edit a number on the canvas or in Node Focus, then explicitly Run. Inspect each inference component's Raw tab or open its recorded generation in Focus. The three viewers show separate results. Compare stored runs from Node Focus after changing a value and running again.

The branches share task, system instructions and provider. Temperature changes sampling behavior, with effects dependent on the model and backend. Meaningful comparisons require repeated trials with controlled conditions. The workflow makes three sequential calls per run and has no automatic sweep.

## Manual LM Studio verification

1. Start LM Studio's OpenAI-compatible server and load a chat model. Note its base URL and exact model ID.
2. In Providers create a local profile with that URL, model ID and the LM Studio dialect. Leave generation defaults unset. Set appropriate deadlines and an optional token ceiling.
3. Open Temperature Bench, choose the profile on Shared provider and inspect the three Number values and their connected Sampling Settings. Save and export a copy if desired.
4. Obtain owner approval for three live calls before pressing Run. Inspect each Raw request and the recorded generation fields. Check the transmitted temperatures and provider logs if available. HTTP success alone does not establish that the model applied them.
5. Read the three outputs. Change one value and obtain approval for another three-call run. Compare recorded generation and outputs in Node Focus. Check that the first run retains its original values.
6. Disable a temperature wire and set a local temperature in Sampling Settings. With approval, run again and inspect the fallback. Re-enable the wire to restore the connected value.

No live LM Studio verification was performed for this checkpoint.

## Context window

The optional **Context window tokens** setting records a locally supplied model limit for context estimates. It changes no provider request parameter. See [Context Usage](CONTEXT_USAGE.md) for capacity calculations and unknown limits.
