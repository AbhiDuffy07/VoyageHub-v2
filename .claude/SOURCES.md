# Pinned sources for .claude/ (installed by scripts/install-claude-tools.ps1)

| Source | Commit | Installed |
|---|---|---|
| obra/superpowers | 22f0b463e7a5e579904dd6211a520321035526f7 | skills/brainstorming |
| affaan-m/everything-claude-code | b38be6a7f6350964d59328b52f0624e1d1d552d1 | 15 skills, 8 agents, rules common/typescript/python |
| vercel-labs/agent-skills | 1a2c79d4e6c4a2283dc2c614b6538cbe1ed5ca62 | skills/react-native-skills |
| pbakaus/impeccable | c3bb418ee38ee49a6b999b7752c1368f3123a2bd | skills/impeccable |
| emilkowalski/skills | c8a79627b59d72d764d6ab6f2c87c09a48169833 | skills/animate-expo, break-ui, review-animations, emil-design-eng |
| VoltAgent/awesome-design-md | fcc70284932276d085f01ef9f83edde90b1258cb | not copied; examples read from C:\Projects\AI_Travel_Pro\_claude-sources\designmd\design-md |

## Claude Code plugins (project scope, enabled in `.claude/settings.json`)

Installed with `claude plugin install <name>@<marketplace> --scope project`.

| Plugin | Version | Marketplace | Why |
|---|---|---|---|
| ponytail | 5.3.3 | DietrichGebert/ponytail (marketplace commit 96608e078b2d5ea607c5c3b8b5a54d1c1fba6846 when installed) | Trial: write the least code that solves the task. Superpowers TDD wins if they disagree. |
| typescript-lsp | 1.0.0 | anthropics/claude-plugins-official | TypeScript code intelligence for `mobile/`. Needs `typescript-language-server` + `typescript` on PATH. |
| pyright-lsp | 1.0.0 | anthropics/claude-plugins-official | Python code intelligence for `backend/`. Needs `pyright` on PATH. |
| claude-md-management | 1.0.0 | anthropics/claude-plugins-official | Keeps CLAUDE.md current. |

Language servers for the two LSP plugins (installed globally with npm, outside this repo, 2026-11-07): typescript-language-server 6.0.3, typescript 7.0.2, pyright 1.1.414.

Ponytail notes: it registers SessionStart / SubagentStart / UserPromptSubmit hooks (local Node scripts). Its "task board" writes a per-turn CSV to `~/.config/ponytail/band/` (outside this repo). The webhook is empty by default, so nothing is sent off this machine.

To update a tool: change its commit in the script, review the diff, and re-run on a new branch.
