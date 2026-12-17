# V0.2 — The Application

The desktop preview runs the same independent agent core as the CLI. It uses Electron rather than the originally proposed Tauri shell to reuse the Node.js runtime without a second sidecar or duplicated implementation. The renderer is sandboxed and isolated from Node; the main process brokers workspace, model and session operations through a narrow IPC bridge. The workspace tool runner itself is NOT an OS-level sandbox.

## Run from source

Node.js 22 or newer.

    cd agent
    npm install
    npm test
    npm run desktop

Choose a project directory, enter a tool-capable model ID, then run a task. Ollama is the default; install and start Ollama separately and pull a compatible model before using it. Hosted providers require the user's own credentials. Custom URLs must use HTTPS or loopback HTTP. No provider fallback occurs automatically.

The CLI remains available without desktop dependencies:

    node src/cli.js --stream --model YOUR_INSTALLED_MODEL "Review this repository"

## What's new

- Streaming SSE for OpenAI-compatible and Anthropic endpoints; JSON fallback for non-streaming compatible servers.
- Local session creation, selection, deletion and continuation. Conversation text (not a full tool trace) persists in the OS application-data directory. Tool calls, tool results and credentials are not deliberately persisted; model/user text can still contain sensitive data. No encryption-at-rest guarantee.
- Model/provider selection, per-run API key entry, endpoint configuration, read-only default and explicit hosted-data confirmation.
- Live execution activity and bounded command output; not an interactive PTY.
- Before/after line diff for file writes and exact program/argument preview for commands. Approval is per operation and expires after three minutes. Denied operations do not modify files.
- Stop requests cancel inference and the directly spawned process where possible. Already-approved changes are not rolled back; child process trees may outlive the direct process.
- Responsive warm monochrome interface, automatic light/dark theme and keyboard-visible controls.

## Limitations / next milestone

This is a source-run developer preview. Native installers, app signing, packaging, dependency lockfile and reproducible desktop builds are outstanding. Live provider behavior and desktop GUI launch on macOS/Windows/Linux need verification. The CLI and core tests use mock endpoints. Session continuation is conversation-based, not lossless checkpoint replay. Tool execution uses host permissions; do not run in an untrusted project without a disposable sandbox. The next milestone adds repository indexing, context budgets, checkpoints and OS-level isolation.
