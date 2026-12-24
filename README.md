# Abould Development Workspace

> **Monorepo workspace for the Abould end-to-end delivery pipeline** — housing [`abould-autopilot/`](abould-autopilot/README.md) alongside local clones of its sibling skills (`Abould-Design/` and `Abould-QA-Skill/`).

```mermaid
flowchart LR
    PRD["PRD / Notes"] --> AP["abould-autopilot/<br/>Orchestrator · Gates · Worktrees · Live Board"]
    AP -->|DESIGN stage| AD["Abould-Design/<br/>(local clone · gitignored)<br/>Figma MCP · Tokens · Screens"]
    AP -->|TEST stage| AQ["Abould-QA-Skill/<br/>(local clone · gitignored)<br/>abould-autotest · Findings · PDF Report"]
    AD -->|design/handoff.md| AP
    AQ -->|qa/merged.json| AP
```

---

## Workspace Structure

| Directory | Tracked in Git | Upstream Source | Role |
|---|---|---|---|
| [`abould-autopilot/`](abould-autopilot/README.md) | Yes | [`personal-skills/development`](https://github.com/personal-skills/development) | State-machine orchestrator (`src/`), deterministic fail-closed Python gates (`gates/`), 1:1 `abould-design` (`3.7+`) workflow, heavy-app QA & video frame extraction, SSE Live Board (`board/`), Windows `.ps1` scripts, agent prompts, schemas, benchmarks, and multi-stack templates (`next-postgres`, `flutter-firebase`, `react-native-node`, `fastapi-sqlalchemy`, `nestjs-postgres`, `devops/`, `qa/`) |
| [`board-preview/`](board-preview/server.ts) | Yes | Local mock UI | Hardened standalone mock Live Board server (port `3401`) with `Map` lookups, strict JSON/URI parsing, 128 KB body limit, cached HTML, and `404`/`409` state guards |
| [`personal-skills/`](personal-skills/README.md) | Yes | Local custom skill | Unified UI skill combining `Abould-Design` quality floor, `Ponytail` reuse-first ladder, and automatic routing across GSAP, shadcn, 21st.dev, taste, shaders, and motion libraries |
| `Abould-Design/` | No (`.gitignore`d local clone) | [`akhilgupta07as/Abould-Design`](https://github.com/akhilgupta07as/Abould-Design) | Product planner, plan verifier, and Figma MCP design pipeline (`abould-design`) |
| `Abould-QA-Skill/` | No (`.gitignore`d local clone) | [`akhilgupta07as/Abould-QA-Skill`](https://github.com/akhilgupta07as/Abould-QA-Skill) | Autonomous multi-agent QA, finding verification, and regression suite (`abould-autotest`) |

> [!NOTE]
> `Abould-Design/` and `Abould-QA-Skill/` are kept as independent local clones (preserving their own `.git` repositories) and excluded via [`.gitignore`](.gitignore).

---

## Quick Start

<details>
<summary><strong>1. Clone local sibling skills (on a fresh checkout)</strong></summary>

```bash
git clone https://github.com/akhilgupta07as/Abould-Design.git Abould-Design
git clone https://github.com/akhilgupta07as/Abould-QA-Skill.git Abould-QA-Skill
```

</details>

<details>
<summary><strong>2. Run Abould Autopilot tests, board, and dry run</strong></summary>

```bash
cd abould-autopilot

# Run all Python gate tests and TypeScript orchestrator/board tests
npm run test:all

# Type-check TypeScript sources
npm run typecheck

# Start the Live Telemetry Board (http://127.0.0.1:3400)
npm run board

# Run an end-to-end Autopilot dry run (in another terminal)
npm run autopilot -- --config autopilot.yaml.example --prd examples/canteen-prd.md --auto-approve
```

</details>

---

## Documentation Index

- **[Example Prompts (`EXAMPLE-PROMPTS.md`)](EXAMPLE-PROMPTS.md)** — Ready-to-copy prompts for testing Web, Flutter, React Native, Backend, Full-Stack, and Video-Match Design & Motion
- **[Abould Autopilot Documentation](abould-autopilot/README.md)** — Architecture, Mermaid diagrams, gate suite, bug loop, CLI & Live Board API
- **[Skill Entry Point](abould-autopilot/SKILL.md)** — Claude Code & Antigravity skill rules and Stop hook
- **[Technical Specification](abould-autopilot/docs/spec.md)** — State machine, run folder contracts, and runtime modes
- **[Agent Rules](abould-autopilot/AGENTS.md)** — Universal rules and Ponytail reuse-first discipline
