# Chess Agent Arena

Face local AI coding agents and **Stockfish 18 WASM** over the board—with inline position evaluation, an interactive AI Coach & Chat panel, and live move commentary.

![TypeScript](https://img.shields.io/badge/TypeScript-5.8-191613?style=flat-square&logo=typescript&logoColor=d4a959)
![React](https://img.shields.io/badge/React-19-191613?style=flat-square&logo=react&logoColor=d4a959)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-191613?style=flat-square&logo=tailwindcss&logoColor=d4a959)
![Stockfish 18](https://img.shields.io/badge/Stockfish_18-WASM-191613?style=flat-square&logo=webassembly&logoColor=d4a959)
![Vitest](https://img.shields.io/badge/Tests-Vitest-191613?style=flat-square&logo=vitest&logoColor=d4a959)

<p align="center">
  <img src="docs/chess-agent-arena-preview.png" alt="Chess Agent Arena — warm Salon UI with inline Stockfish evaluation and AI Coach chat" width="100%" />
</p>

## Highlights

- **Local AI Agent Opponents** — Connect your locally installed AI coding CLIs to play against frontier LLMs with configurable thinking effort (`Fast` / `Balanced` / `Deep`), move commentary, and automatic legal-move validation with retry-and-resign rules.
- **Inline Stockfish 18 WASM** — Play against 5 curated strength tiers (`~800` to full-strength `Max`) and toggle live multi-PV analysis, vertical evaluation bar, and best-move arrows directly on the main board without switching tabs.
- **AI Coach & Match Chat** — Full-height conversation column logging move-by-move opponent commentary (with clickable move pills to jump to any ply) alongside live position-aware coaching prompts (`Hint`, `Threats`, `Best plan`) and clickable candidate moves.
- **Warm Salon Interface** — Espresso, walnut-and-parchment board, custom Staunton SVG pieces, drag-and-drop or click-to-move interaction, inline promotion picker, keyboard history navigation, and synthesized Web Audio cues.
- **FEN & PGN Support** — Load custom FEN positions, import PGN games, step through history with arrow keys, and copy FEN or PGN with one click.

## Supported Harnesses

| Harness | CLI | Notes |
| :--- | :--- | :--- |
| **Antigravity** | `agy` | Local CLI sign-in with Gemini & Claude model options |
| **OpenAI Codex** | `codex` | Browser or device-code login with reasoning effort support |
| **Claude Code** | `claude` | Supports Anthropic Console API billing (recommended) or local login |

## Architecture

```text
├── src/
│   ├── App.tsx                     # Unified workspace, tabless header, and inline engine toggle
│   ├── components/
│   │   ├── ChessBoard.tsx          # Interactive 8x8 board, drag/drop, promotion, best-move arrow
│   │   ├── CoachChatPanel.tsx      # AI Coach & match commentary chat feed + composer
│   │   ├── InlineMatchDeck.tsx     # Horizontal move ribbon, inline PV lines, FEN/PGN drawer
│   │   ├── NewMatchModal.tsx       # Stockfish & local AI harness match configuration
│   │   ├── HarnessAuthModal.tsx    # Local CLI detection, login sessions, and model previews
│   │   ├── EvalBar.tsx             # Live Stockfish advantage bar
│   │   └── PlayerBar.tsx           # Engraved player plates with captured material
│   ├── hooks/
│   │   ├── useChessGame.ts         # Unified game state, AI turn loop, inline Stockfish, chat log
│   │   └── useHarnesses.ts         # Harness bridge status & auth polling
│   └── lib/
│       ├── stockfishEngine.ts      # Stockfish 18 WebAssembly worker controller
│       ├── chessHelpers.ts         # Material, outcomes, SAN/UCI conversion, PGN/FEN helpers
│       └── __tests__/              # Vitest suites for UCI parsing, chess rules, & harness bridge
└── server/
    ├── harnessBridge.mjs           # Spawns local agy / codex / claude CLIs with strict move checks
    ├── harnessRegistry.mjs         # CLI catalog, model allowlists, and effort validation
    ├── moveParser.mjs              # Legal-move prompt builder & JSON/SAN/UCI response extractor
    ├── viteHarnessPlugin.mjs       # Attaches the harness API to Vite dev/preview servers
    └── standalone.mjs              # Serves the production dist/ bundle with the harness bridge
```

## Quick Start

```bash
npm install
npm run dev
```

For a production build served alongside the local harness bridge:

```bash
npm start
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Copies Stockfish 18 WASM assets and starts Vite with the local harness bridge |
| `npm run build` | Typechecks with `tsc -b` and outputs the production bundle to `dist/` |
| `npm start` | Builds and serves the production app + local harness bridge via Node |
| `npm run typecheck` | Runs strict TypeScript checks without emitting files |
| `npm test` | Runs the Vitest unit test suite (`chessLogic` & `harnessMoveParser`) |

## Usage & Provider Terms Notice

**CLI Harness mode is intended strictly for local, single-user personal play.**

- Do **not** deploy or host the CLI harness bridge publicly with shared credentials or pool a personal subscription across multiple users—that violates provider Terms of Service.
- Credentials stay inside each official CLI's own local keyring; this app spawns the unmodified local CLI binaries and never extracts or proxies OAuth tokens.
- For **Claude Code**, **Anthropic Console API billing** (`Console API` / `claude auth login --console`) is recommended over a consumer `claude.ai` subscription.
- If you plan to host this application publicly or support multiple users, replace CLI harness mode with direct developer API keys (Anthropic, OpenAI, or Gemini APIs).
