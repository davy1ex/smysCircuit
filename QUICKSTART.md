# Quick Start

## Requirements

Use Node.js 24 and npm. The verified development environment is macOS. Other operating systems remain unverified. Install and start LM Studio with a model loaded if you want to run local inference. SMYS Circuits does not include model weights.

## Install and start

Clone the repository, then enter the checkout.

```sh
git clone https://github.com/davy1ex/smysCircuit.git smys-circuits
cd smys-circuits
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). Stop the server with Ctrl+C. The `PORT` environment variable changes the loopback port. To keep a separate data directory, set `CIRCUITS_DATA_DIR` to an owner-only directory before starting.

## Connect a model

1. Choose **Models** in the left rail. Select **LM Studio** or **Custom OpenAI-compatible**. For a typical local LM Studio server use `http://127.0.0.1:1234/v1`.
2. Choose **Discover models** and select a model, or enter the exact Model ID manually. For a remote HTTPS destination, enter a key if needed and explicitly trust the destination.
3. Save the profile and choose **Set as default**. Close Settings.
4. Open **Templates**, inspect **Basic Inference**, then choose **Use template**. Open **Operator Dock** from the editor toolbar and edit **Your question** and choose **Run**. Read the result in the dock.
5. Restart with the same data directory and open the saved project from **Workflows**.

The adapter uses Chat Completions. A node or workflow binding can override the local default. See [Models & Providers](docs/MODELS_PROVIDERS.md) for precedence and troubleshooting.

A connection test is a separate request. Private data sent to an external provider requires additional approval. A local server must be running and its model loaded before a request can succeed.

## Troubleshooting

- If installation reports an engine error, check `node --version` and switch to Node 24.
- If the port is occupied, stop the other process or set `PORT` to another port.
- If inference fails, check the base URL, model ID, provider trust and server availability. Inspect the run error before retrying.
- If the data directory is rejected, ensure it is owned by your user and has mode 0700. Preserve the matching vault key when restoring a database.

See the [workflow demonstrations](docs/WORKFLOW_DEMOS.md), [operator guide](docs/OPERATOR_GUIDE.md) and [security guidance](SECURITY.md).

To reuse a configuration, select a node and choose **Node actions → Save as preset**. Select the fields to copy, then find the preset in **Nodes**. See [Component Workshop](docs/COMPONENT_WORKSHOP.md) for the source contribution procedure.
