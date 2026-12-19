# started.

**Software engineering, independently.**

Started is an open-source agent for building software. It reads your codebase, implements changes, executes commands and verifies its work—all within your development environment.

Your models. Your tools. Your source code.

## V0.1 — foundation preview

Dependency-free Node.js CLI with local Ollama by default, OpenAI-compatible endpoints and native Anthropic messages. No account, gateway or mandatory telemetry. Requests go directly to the configured model provider. Hosted providers receive task text and tool results.

Requires Node.js 22+. From the repository root:

    cd agent
    npm test
    node src/cli.js --help
    node src/cli.js --model YOUR_INSTALLED_TOOL_CAPABLE_MODEL "Explain this repository"

Optional: npm link from agent/ installs the started-agent command, avoiding collision with the existing kit CLI. For hosted inference, explicitly select --provider openai or --provider anthropic, specify a supported --model, and set STARTED_API_KEY in your shell. --base-url overrides the provider endpoint. Only use trusted endpoints and appropriately scoped credentials. Never commit API keys.

Use --write for interactive edits and commands; each requires approval. Noninteractive runs deny mutations. Commands execute on the host with OS permissions, not in a sandbox. Use a disposable environment for untrusted projects.

The existing Apache-2.0 kit runtime and CLI are preserved. This directory is independently MIT licensed; third-party provider terms still apply.

## Status

Early CLI preview. Live inference, OS-level sandbox, process-tree limits, streaming, persistent sessions, signed installers and desktop UI remain outstanding. The included tests use mock providers. No production readiness or benchmark claims.

Serve the static site: python3 -m http.server 8080 --directory site
