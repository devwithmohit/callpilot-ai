# CallPilot AI

**CallPilot AI** is a personal, local-first Windows 11 desktop Live Call & Deal Intelligence Assistant built with **Tauri v2**, **Rust**, **React 19**, **TypeScript**, **Tailwind CSS**, and **SQLite**.

It runs as an unobtrusive, always-on-top, screen-share-protected overlay during live client calls, discovery meetings, and technical interviews—capturing both sides of the conversation, tracking deal & relationship intelligence, and generating evidence-based post-call debriefs and coaching.

---

## Key Capabilities

- **Windows WASAPI Dual-Audio Capture:** Captures `[Client]` system loopback audio and `[You]` microphone VAD simultaneously with acoustic echo suppression, silence/hallucination filtering, and graceful stop-flush.
- **Screen-Share Stealth Overlay:** Uses `contentProtected: true`, `alwaysOnTop: true`, and transparent/frameless window controls so the live teleprompter stays private during screen sharing.
- **BYOK Streaming AI & STT:** Supports Bring-Your-Own-Key **Groq** (Whisper STT + fast LLMs), **Google Gemini** streaming SSE, and custom cURL providers with request-ID correlation and automatic fallback.
- **Structured Live Teleprompter:** Streams `SAY THIS` and `ASK NEXT` first with collapsible `WHY THIS RESPONSE?`, `ALTERNATIVE RESPONSE`, `TECHNICAL EXPLANATION`, and `BUSINESS CONTEXT`, plus 1-click refinements (`Make shorter`, `Make more natural`, `More confident`, `Simplify English`) and a `Pause AI` toggle.
- **3-Layer Living Client Memory (SQLite):**
  - **Layer 1 — My Playbook:** 18 verified fields (capabilities, pricing, scope limits, portfolio, and never-promise guardrails).
  - **Layer 2 — Client Profile:** Per-client identity, tech stack, pain points, requirements, objections, and deal stage with strict `client_id` isolation.
  - **Layer 3 — Omnichannel Interactions:** Unified timeline importing WhatsApp `.txt`, LinkedIn `.csv`, Email `.eml`/`.txt`, `.md`, `.pdf`, and `.docx` files with review-before-save extraction.
- **Pre-Call Briefs, Opportunities & Post-Call Coaching:** Generates Pre-Call Meeting Briefs, 4-category Opportunity classifications + 15-point feasibility assessments, anonymized selective web research, and transcript-quote-backed Communication Coaching.
- **Strict Local-Only Mode:** Opt-in telemetry (disabled by default) and a Strict Local-Only toggle that blocks all non-LLM outbound requests.

---

## Global Shortcuts

- `Ctrl + \` — Toggle floating overlay visibility
- `Ctrl + Shift + D` — Toggle Dashboard window
- `Ctrl + Shift + M` — Toggle microphone / audio capture

---

## Local Development & Build

### Prerequisites

- **Node.js** (via Volta, `v26+`) & **pnpm** (`v12+`)
- **Rust** (`stable` toolchain) & **Cargo**
- **Windows 11** (for WASAPI loopback capture & `.exe` / `.msi` installer builds)

### Setup & Run

```bash
pnpm install
pnpm tauri dev
```

### Verification & Production Build

```bash
# Unit & integration tests
node --test src/lib/sales-hud/parser.test.ts src/lib/intelligence/intelligence.test.ts

# TypeScript + Vite production bundle
pnpm build

# Rust backend check
cargo check --manifest-path src-tauri/Cargo.toml

# Full desktop bundle
pnpm tauri build
```

---

## Author & License

- **Author:** Mohit Singh Rawat ([@devwithmohit](https://github.com/devwithmohit))
- **Repository:** [https://github.com/devwithmohit/callpilot-ai](https://github.com/devwithmohit/callpilot-ai)
- **License:** [GNU GPL v3](./LICENSE)
