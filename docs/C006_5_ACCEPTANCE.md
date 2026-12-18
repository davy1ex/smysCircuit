# Release candidate manual acceptance

Use Node 24 and a fresh owner-only data directory. Keep an existing installation and its data separate.

1. Clone the candidate checkout, run `npm ci`, `npm run build` and `npm start`. Open the loopback address in the console.
2. Open Models in the rail. Start LM Studio with a loaded model, or use an approved Custom OpenAI-compatible endpoint. Discover models or enter the model ID, save the profile and set it as default. For remote endpoints review and trust the destination.
3. Open Templates, inspect Basic Inference and choose Use template. Open Operator Dock, edit Your question and choose Run only when ready to send the request. Confirm the result and inspect the recorded inputs.
4. Stop the server with Ctrl+C. Start it with the same data directory and reopen the saved project in Workflows. Verify the default and history remain available.
5. Check an unavailable endpoint and recover by correcting the URL. Confirm there is no automatic retry. A connection test requires separate authorization.
6. For an upgrade, back up a stopped prior-version data directory including its vault key. Start the candidate against a copy, then check project IDs, history and provider settings. Retain the original backup.
7. Review keyboard navigation and canvas interaction on actual hardware. Assess the walkthrough with a first-time user and record any friction.

Real inference, remote transfers and connection tests require explicit owner authorization. The automated release smoke uses a local fixture.
