# Nocturne Chess

A browser-based chess application built with React, TypeScript, Tailwind CSS, `chess.js`, and Stockfish 18—with optional local AI opponent support via the **Antigravity (`agy`)**, **OpenAI Codex (`codex`)**, and **Claude Code (`claude`)** CLIs.

## Features

- **Play vs. Stockfish 18** (in-browser WASM engine with adjustable skill levels) or **Pass & Play** locally.
- **Play vs. Local AI Harnesses**: Sign in through your locally installed `agy`, `codex`, or `claude` CLI, pick a model and thinking effort (`Fast` / `Balanced` / `Deep`), and play against AI models with move commentary and automatic legal-move validation.
- **Local Harness Bridge**: Automatically attached to Vite during `npm run dev` / `npm run preview`, or served via `npm start` (`server/standalone.mjs`).

## Getting Started

```bash
npm install
npm run dev
```

For a production build served with the local harness bridge:

```bash
npm start
```

Run typechecking and unit tests:

```bash
npm run typecheck
npm test
```

## Usage & Provider Terms Notice

**CLI Harness mode is intended strictly for local, single-user personal play.**

- Do **not** deploy or host the CLI harness bridge publicly with shared credentials or pool a personal subscription across multiple users—that violates provider Terms of Service.
- Credentials stay inside each official CLI's own local keyring; this app spawns the unmodified local CLI binaries and never extracts or proxies OAuth tokens.
- For **Claude Code**, **Anthropic Console API billing** (`Console API` / `claude auth login --console`) is recommended over a consumer `claude.ai` subscription.
- If you plan to host this application publicly or support multiple users, replace CLI harness mode with direct developer API keys (Anthropic, OpenAI, or Gemini APIs).
