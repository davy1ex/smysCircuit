# C003.10.1 live acceptance diagnosis

## Observed interaction

The owner’s local SQLite run contained the following sequence. Identifiers and unrelated session data are omitted.

| Stage | Recorded evidence |
|---|---|
| Pending request | English task asking to solve $3x + 5 = 20$ and show the steps. Language English, answers 0, assistance 0. |
| Selected action | `clarify` with `text` set to `пиши на русском`. |
| Routing | The classifier did not execute. Only the `message` action reached it. The event remained `clarify`. |
| Evaluation request | The request contained the English state, expected number 5, and the original `clarify` result with its text. |
| Structured response | The evaluator returned a Russian task and Russian acknowledgment, expected 5, `correct: false`, and `assessment: other`. |
| State update | The workflow copied feedback. It copied task only for language, difficulty or topic actions. The language field remained English. Assistance became 1 and answers remained 0. |
| Next request | The pending specification contained the original English task, Russian acknowledgment and language English. |

The language preference was acknowledged in generated feedback and never persisted. The model returned a translated task, but the workflow discarded it.

## Correction

The examples now route Continue submissions through the existing Structured Inference classifier. Its independent intention fields allow a language change, answer and assistance request to coexist. The evaluator receives the original submission, classified intentions and explicit state. Object Update saves an accepted language from the classified event and the new presentation from the evaluator. Canonical task and numeric criterion remain unchanged unless an explicitly requested topic or difficulty change is accepted. End session remains an explicit zero-call action.

The shared composition is used by Adaptive Interview as well. It now needs a configured provider. The optional `showCancel` specification field affects presentation only and defaults to showing Cancel run. Deterministic approval and rejection controls remain available through the generic contract.

## Verification and limits

The [tutor](images/c003101/correction-tutor-trace.json) and [interview](images/c003101/correction-interview-trace.json) traces record actual state transitions and requests against a deterministic loopback fixture. The integration suite also exercises an explicitly configured Clarify action with supplementary language text and a Change language action. These fixtures verify propagation and routing. They cannot establish live model classification, translation fidelity or reasoning quality. Live provider calls require separate owner approval.
