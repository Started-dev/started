# started.

**Software engineering, independently.**

Started is an open-source agent for building software. It reads your codebase, implements changes, executes commands and verifies its work—all within your development environment.

Your models. Your tools. Your source code.

## V0.2 — developer preview

A local-first agent harness, terminal CLI and desktop workspace. No account, gateway, mandatory subscriptions or mandatory telemetry. Requires Node.js 22+.

### Desktop

From the repository root:

    cd agent
    npm install
    npm test
    npm run desktop

Select a project directory, configure a tool-capable model and describe a task. Ollama is the default; install and start it separately. OpenAI-compatible and Anthropic providers are supported with your own API credentials. Hosted providers receive task context and relevant tool results. Use trusted endpoints.

The application includes streaming responses, local session continuation, tool activity, command output, and file change previews before approval.

### CLI

    cd agent
    node src/cli.js --help
    node src/cli.js --stream --model YOUR_INSTALLED_TOOL_CAPABLE_MODEL "Explain this repository"

Optional: npm link installs the started-agent binary, avoiding collision with the older kit CLI. Set STARTED_API_KEY for hosted providers, or use the provider-specific environment variable. Never commit keys. Use --write for individually approved edits and commands. Noninteractive runs deny mutations.

### Safety and status

Read-only by default. Host commands are not sandboxed, and approved writes are not automatically rolled back. Local conversation history may contain sensitive information; delete it through the desktop UI. Live provider and GUI testing, signed installers, OS-level isolation, full tool history replay and benchmarks remain outstanding. See [application notes](docs/APPLICATION.md) and [architecture](docs/ARCHITECTURE.md).

The existing Apache-2.0 kit runtime and CLI are preserved. The agent directory is independently MIT licensed; third-party terms still apply.

Serve the static site: python3 -m http.server 8080 --directory site
