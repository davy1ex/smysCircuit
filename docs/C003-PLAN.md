# C003 implementation plan

Owner scope is the C003 Human Interlock request. Start at ef0cc29. Acceptance covers durable waiting, explicit operator decisions, workspace recovery, two editable examples, and regression checks. A14–A15 and the C003 checks in ACCEPTANCE.md apply. Owner review and physical trackpad testing remain pending.

1. Align product direction and recording plan.
2. Persist generic suspension requests and frozen continuation state. Accept one validated action transactionally, commit its output, and resume the sequential scheduler. Interrupt active work on restart without replay.
3. Register Human Interlock and expose controls in the node and workspace. Keep provider trust separate.
4. Add Task Decoder and Brain Gym examples, deterministic tests and review evidence.

Constraints include one global run, TEXT initially, no live inference, no external effects, no C004 work. Historical approvals never authorize new runs. Partial execution cannot implicitly reuse an interlock. Test with isolated SQLite, loopback fixtures and production browser checks. Active provider calls interrupted by a crash are never automatically retried.
