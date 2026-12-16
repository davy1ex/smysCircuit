# Recording plan

Record the current application with progressively richer editable circuits. Use actual observed outputs and separately authorize live inference. Keep credentials and personal information out of footage.

1. Basic Input → LLM → Output.
2. Explicit prompts, provider configuration and context.
3. Controlled Amnesia.
4. Human Interlock.
5. Brain Gym.
6. Human Profile and digital conscience.
7. Copium Detector.
8. Creating a community component through Codex.
9. Final reusable workflow collection and public release.

Scenes 6–9 require later owner-approved slices. Circuit Architect remains experimental. Historical builds are useful when showing the addition of a capability. Use a separate checkout and database, leaving the development branch untouched.

```sh
git worktree add --detach /tmp/circuits-c001 <historical-commit>
cd /tmp/circuits-c001
npm ci
npm run build
CIRCUITS_DATA_DIR=/tmp/circuits-recording-c001 PORT=4318 npm start
```

Choose the commit from Git history and use a fresh owner-only data directory. Remove the worktree after review with `git worktree remove`. Never reuse a current database with an older build. Historical C001 is identified in the historical handoff and C002.1 is at 4c1447c. No recording flags or simulated live behavior are required.
