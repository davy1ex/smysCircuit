<p align="center">
  <img src="apps/web/public/brand/mark.svg" width="72" alt="SMYS Circuits logo">
</p>

# SMYS Circuits

**Visual engineering for human and artificial intelligence.**

[English](README.md) · [Русский](README.ru.md)

**Stop designing prompts. Start designing thinking.**

SMYS Circuits is a local-first visual workspace for building, inspecting and executing AI-powered intellectual processes. Connect language models, memory, knowledge, human decisions and control logic into editable circuits. A conventional chat is one possible circuit.

![Intellectual Department in the circuit editor](docs/images/shell/grouped.png)

## Contents

- [What can you build?](#what-can-you-build)
- [Quick Start](#quick-start)
- [Example circuits](#example-circuits)
- [Workspace and architecture](#workspace-and-architecture)
- [Project status](#project-status)
- [Contributing](#contributing)
- [Security and license](#security-and-license)

## What can you build?

- Programmable conversations and multi-model discussions
- Independent analysis with explicit, inspectable inputs
- Human review and bounded feedback loops
- Personal knowledge circuits and reusable workflows

Each model call uses the inputs wired into its node. System instructions, context and messages can be inspected separately. Provider configuration is local to the installation.

## Quick Start

Install Node.js 24 and npm. From the repository directory run

```sh
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). Open **New → Hello Intelligence**. In the Operator Dock, choose **Configure providers**, save a provider and select it. Edit the question, then choose **Run workflow** and read the result. Model weights are not bundled. See [Quick Start](QUICKSTART.md) for cloning, LM Studio and remote provider setup. Use **Nodes** to build a circuit or reuse a saved preset. See [Component Workshop](docs/COMPONENT_WORKSHOP.md) and [Contributing](CONTRIBUTING.md) for preset creation and reviewed source contributions.

## Example circuits

| Circuit | Explore |
|---|---|
| [Hello Intelligence](examples/workflows/01-hello-intelligence.json) | A task, one inference and a Markdown viewer |
| [MultiChat](examples/workflows/22-multichat.json) | Independent participants with explicit message routing |
| [Human Interlock](examples/workflows/06-human-interlock.json) | A durable human review before continuation |
| [Copium Detector](examples/workflows/20-copium-detector.json) | Explicit personal principles in a decision audit |

Open examples from **New**. The [workflow guide](docs/WORKFLOW_DEMOS.md) describes setup and inspection. See the [screenshot gallery](docs/PUBLIC_SCREENSHOTS.md). Screenshots show the application UI at different development checkpoints. The hero uses a local fixture profile and shows an idle graph.

## Workspace and architecture

The editor exposes typed ports, node controls, execution evidence and durable human decisions. Registered components define behavior and validation. A sequential executor runs the graph, while SQLite stores local definitions and execution evidence. Portable workflow JSON excludes credentials and run history. Read the [architecture](docs/ARCHITECTURE.md), [component contract](docs/COMPONENT_CONTRACT.md) and [documentation index](docs/README.md).

## Project status

Developer Preview under active development. Visual editing, explicit inference settings, personal knowledge, human interaction, conditional routing, bounded loops and programmable conversations are implemented. Guided workflow discovery and configuration are implemented for review in C005.1.2. Component Workshop is implemented for owner review. Additional instrumentation is planned. See the [roadmap](docs/ROADMAP.md) and [status](docs/STATUS.md) for scope and evidence.

## Contributing

See [Contributing](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) for source review, testing and extension guidance. Components are registered from reviewed source. The application does not install arbitrary plugins from workflow files.

## Security and license

Local profiles and execution history can contain plaintext private data. External inference transfers the assembled request to the selected provider. Read [Security](SECURITY.md) before sharing workflows or exposing the service. Original project code is licensed under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for separate terms.
