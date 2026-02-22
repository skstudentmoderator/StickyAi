# Product Strategy & Requirements Document (PRD): Sticky Notes AI
*A multi-perspective strategic breakdown incorporating Founder, VP Product, VP Engineering, and VP Growth insights.*

---

## 1. Founder's Vision: The Ambient AI OS
*   **The Trojan Horse:** Sticky Notes AI isn't just a note-taking app; it is a Trojan horse for an ambient AI operating system. We are replacing the messy, unstructured cognitive dump of everyday workers with a structured, action-oriented brain that lives directly on their desktop.
*   **The Moat (Defensibility):** Microsoft or Apple could add basic GenAI to their native apps, but they will move slowly on open-source Model Context Protocol (MCP) integrations, local file system actions, and autonomous agentic delegation. Our moat is deep, customizable agentic workflows inside an ultra-lightweight micro-UI.
*   **The Ultimate Goal:** To be the default "Command Center" for knowledge workers. Unobtrusive, lightning-fast, and infinitely extensible.

## 2. VP Product: Product Strategy & User Journey
*   **The "Aha!" Moment:** Must occur within the first 10 seconds of use. For example: A user pastes a messy CSV into a note, types `/@Formatter - make this a neat markdown table`, and it instantly reformats right there. No tabs, no context switching.
*   **The Wedge (Target Audience):** We target power users, researchers, and developers who suffer from "tab overload" and need rapid API interactions without launching heavy IDEs (like Cursor) or web wrappers (like ChatGPT/Notion).
*   **Core Product Pillars:**
    *   **Zero Friction:** Keyboard-first shortcuts, native Windows fluent design.
    *   **Micro-Agents (Perks 1, 7, 10, 11):** Each note is an isolated, persistent AI actor. It can use tools, break down tasks, and execute them.
    *   **Contextual Mesh (Perks 8, 9):** Notes aren't silos. They read local system paths (e.g., `C:/logs/`) and can query other notes natively (e.g., `/Command Summarize Note1 and Note2`).
    *   **State & Sync (Perks 2, 3, 4, 5):** Cloud sync toggle, email routing for deep tasks, and granular version history.

## 3. VP Engineering: Architecture & Constraints
*   **Ultra-Lightweight Client constraint:** Heavy frameworks like Electron are forbidden to achieve the "native Windows feel." We will utilize **Tauri (Rust)** or **WinUI 3 (C#/.NET)**. 
    *   *Target memory footprint:* `< 50MB` idle in the system tray, `< 150MB` per active canvas.
*   **Hybrid AI Engine:**
    *   **Local Tier (SLM):** Run an optimized Small Language Model (e.g., Llama-3-8B or Phi-3) via ONNX Runtime locally. This handles the "Inline Text Helper" (Perk 1), grammar fixes, and fast routing queries with *zero latency*.
    *   **Cloud/Agent Tier:** Heavy cognitive tasks, complex API orchestrations (Perk 7), and overarching plans are routed to the cloud (e.g., delegating to OpenAI or Manus AI), heavily utilizing async UI loading states.
*   **Storage & The "Note Mesh":**
    *   **Database:** Local SQLite for fast retrieval, coupled with a lightweight local Vector DB (like LanceDB) to embed note contents. This enables the semantic search across notes (Perk 9).
    *   **Security:** API keys and MCP configs must be stored securely using Windows Credential Manager. File system access (Perk 8) requires explicit user consent boundaries to prevent rogue AI actions.
*   **MCP Integration:** A built-in plugin manager to digest standard Model Context Protocol (MCP) JSON configurations natively.

## 4. VP Growth: Go-To-Market & Virality
*   **Built-in Virality (The Email Loop - Perk 4):** When a note completes a heavy task and emails the user the update, the email footer explicitly states: *"Task automated securely on desktop via Sticky Notes AI. Get your ambient AI brain."* This creates a dark-social and B2B referral loop.
*   **Community Marketplace (Perk 7):** Users can export their established "Note Templates" (e.g., a sticky note pre-configured with YouTube API MCP and specific prompt instructions) and share them via URLs. We will host a community gallery of these specialized "Sticky Agents".
*   **Retention Metrics:** Our north star metric is the number of `/slash` commands used per day per user. Data shows users who connect an MCP/API integration have a 10x lower churn rate.
*   **Customization as a Hook (Perk 6):** Rich aesthetics (WhatsApp-like textured backgrounds, fluent glassmorphism) are highly shareable on platforms like Twitter/X or TikTok workspace setup videos.

---

## 5. Feature Requirements List (The "11 Perks" Synthesized)

### Identity & State
*   **Perk 2 (Header Metadata):** Auto-generated Title + Connected Email ID displayed gracefully at the top of the canvas.
*   **Perk 3 (Cloud Toggle):** A visible 1-click tickmark to attach the local note to the Cloud, immediately enabling secure multi-device sync mapping.
*   **Perk 6 (Aesthetics):** Custom color palettes and rich text backgrounds for visual categorization.

### Versioning & Output
*   **Perk 4 (Email Digests):** Async notifications sent to the note's linked email upon task completion. Extremely useful for long-running agentic tasks.
*   **Perk 5 (Time Machine):** Immutable event log. Every AI action or text edit is chronologically tracked. Users can slider-scrub through and revert the note's exact history.

### The Agentic Layer
*   **Perk 1 (Inline Helper):** Ghost text, rewrite, summarize, explain features triggered seamlessly inside the canvas.
*   **Perk 11 (Mini-Agent Core):** A lightweight, focused execution environment per note. Not a cluttered chat UI, but a clean command palette.
*   **Perk 10 (Task Planner):** Complex natural language commands are seamlessly deconstructed into a trackable checklist UI within the note itself.

### Integrations & Context
*   **Perk 7 (MCP / APIs / Manus AI):** Map a specific note to external tools (e.g., `@YouTubeDataAPI`). Ability to temporarily outsource heavy task-solving to Manus AI natively.
*   **Perk 8 (Local System Agent):** Safe, sandboxed read-access to Windows file paths provided by the user (e.g., `C:/Projects/Youtube.csv`). 
*   **Perk 9 (Inter-Node Comm):** Notes can call each other like interdependent programmatic functions. The system automatically fetches and processes target notes (via vector search or direct mapping) using commands like. `Fetch @Note1`.

---

## 6. Engineering & Product Roadmap
*   **Phase 1 (Month 1): The Wedge MVP.** Tauri local application framework. Fast text rendering, local SQLite, SLM integration for inline editing, and basic visual customization.
*   **Phase 2 (Month 2): The Integrator.** Introduce `/slash` commands. Connect to OpenAI/Anthropic APIs. Build the Task Planner deconstructor UI (Perk 10).
*   **Phase 3 (Month 3): The Mesh & Cloud.** Introduce local Vector DB for inter-note communication (Perk 9) and local file parsing (Perk 8). Build the Cloud Toggle, user Auth, and Email Update dispatcher.
*   **Phase 4 (Month 4): Growth & Marketplace.** Launch "Sticky Agent" templates for easy MCP setup. Push heavy adoption marketing highlighting the email loops and aesthetic workspace customization.
