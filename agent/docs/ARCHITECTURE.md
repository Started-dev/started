# Architecture

CLI -> runAgent -> provider.complete(messages, tools)
                 -> workspace dispatcher -> host / future sandbox

The standalone agent requires no OpenOnion, Lobstack, Started Runtime or hosted gateway. Local inference is the default; hosted model selection must be explicit. Provider adapters translate native wire formats into a common assistant/tool-message shape. Provider failures surface directly, with no automatic data transfer to another provider.

Bounded step count and request timeout prevent unbounded loops. File access uses lexical containment, protected-path filtering and symlink rejection. These are defense in depth, not a security boundary against hard links or concurrent file changes. Sensitive content can exist elsewhere in a repository. Commands require individual approval, no shell interpolation, and use a reduced environment; they still run with host permissions. Strong process-tree limits, secret isolation and OS-level sandboxing are release gates.

## Desktop execution

The sandboxed renderer uses a narrow preload IPC bridge to the main process. The main process owns workspace selection, model requests, session storage, and per-operation approval. The shell runner remains a host process, not a security boundary. See APPLICATION.md for the source-run workflow and limitations.

## Roadmap and limitations

- V0.2: streaming, structured events, diff-first editing, persistent sessions, Electron desktop workspace (shared Node core), live provider capability validation.
- V0.3: repository indexing, context compaction, token/cost budgets, sandbox, checkpoint recovery.
- V0.4: parallel worktrees, agent roles, test and review workflows with evidence.
- V0.5: scoped MCP integrations and extension SDK.
- V0.6: browser testing, visual review and explicitly authorized deployments.
- V1.0: cross-platform signed releases, public benchmarks, reproducible builds, security review.

Core and desktop remain open source. Future hosting optional. The existing kit engine remains separate; receipts are evidence of completed kit work, not claims of agent success.
