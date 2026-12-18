# 0005 Sub-agent workflow

Status: accepted (after M2), amended below. Where they differ, the latest amendment applies; the current rules are in `.claude/skills/milestone/SKILL.md` and `.claude/agents/`.

## Decision

Development from M3 on runs as one orchestrator session plus two sub-agent types defined in `.claude/agents/`, at first all on Opus (now Sonnet by default, see the amendment after M9e):

- **Orchestrator** (the main Claude Code session): splits a milestone into tasks in `docs/milestones/M<n>.md`, gets the person's approval of that plan, starts implementers, sends each finished branch to a reviewer, sends findings back, merges approved task branches into the milestone branch, runs every check including the Supabase suites and the performance test, and opens one PR per milestone. It stops at each milestone for the person's review, as PLAN.md requires. It does the small shared setup itself (dependencies, routes) so that tasks don't collide.
- **implementer**: one task, in its own git worktree branched from the milestone branch (`worktree.baseRef: head`), on branch `m<n>/t<k>-<slug>`. It stays inside the task's "Touches" list, writes tests, commits, and reports in a fixed format. It never pushes, adds dependencies, or touches the hosted project.
- **reviewer**: read-only review of one task branch against the spec, AGENTS.md, the ADRs and the design principles. It returns a verdict and ranked findings.

## Guardrails

- `.claude/settings.json`:
  - allows the routine pnpm, git and gh read commands;
  - asks the person only before merging a PR; the orchestrator pushes and opens PRs, adds approved dependencies and runs Supabase commands without asking (changed after M3 at the person's request);
  - denies reading `.env` files, including `supabase/functions/.env` with the AI provider key.
- A `SubagentStop` hook (`.claude/hooks/implementer-checks.sh`) runs typecheck, lint and unit tests in the implementer's worktree and blocks it from finishing while they fail (once; the second time it lets the agent stop and report).
- The local Supabase stack is shared by all worktrees: only the orchestrator starts or resets it, and parallel e2e runs use different `E2E_PORT`s.

## Why

Each sub-agent starts without the conversation's context, so the repo itself (AGENTS.md, ADRs, the milestone spec) has to carry everything it needs, which also keeps the codebase agent-friendly. A separate reviewer catches what the author misses. Tasks with disjoint "Touches" lists ran in parallel at first; since M4 one agent runs at a time.

## Amendment after M3: token efficiency

M3 hit the usage limit several times, mostly from four parallel Opus agents, and from fix rounds that resumed agents whose context had grown to 250k+ tokens after the default 5-minute prompt cache had expired. From M4 on:

- **Cache and concurrency.** Sub-agents use a 1-hour prompt cache (`subagentPromptCacheTtl` in `.claude/settings.json`), so resuming an agent for review fixes reads its context from cache. One agent runs at a time (Pro plan; changed from two during M4); four parallel Opus agents exhausted the 5-hour limit in about 2–3 hours.
- **Plan shared code up front.** Most review findings were duplicates built in parallel: numeric fields, snapping, issue lists, i18n sections. Milestone plans (`docs/milestones/TEMPLATE.md`) now have a "Shared building blocks" section, built in T0.
- **Pre-finish checklist.** Implementers run a checklist for the other recurring findings: touch e2e, documented conventions, tests that fail when a mechanism is removed.
- **Read less.** Agents read AGENTS.md (which now carries the design principles) and the task's named docs, not all of PLAN.md.
- **Re-review only when needed.** After fixes, the orchestrator verifies the diff itself. A second full review only happens when a blocker touched shared infrastructure.
- **Session per milestone.** One orchestrator session per milestone; the next milestone starts fresh from the milestone file and the PR.

## Amendment after M9e: models, reviews and output

M9e (seven tasks, every one reviewed, all agents on Opus) used up the 5-hour limit quickly. From M10 on:

- **Sonnet by default.** `implementer` and `reviewer` run on Sonnet. A task marked **Model: opus** in its milestone file (geometry, tracing, `canvas/`, gizmos, core, the store, RLS, the data model) gets an Opus implementer.
- **Review only risky tasks.** Tasks marked **Review: yes** get a reviewer; for the rest, the orchestrator checks the diff against the acceptance criteria and relies on the pre-finish checklist and the stop hook.
- **Read only your task.** Milestone files grew to 17–28 KB with the survey and results. Agents read their own task, "Shared building blocks" and the decisions their **Read** line names; the survey goes under "Planning notes (agents skip)". README and ADR references name a section, and agents read only that section.
- **Small output.** Agents run targeted tests with quiet reporters while working and the full suites once at the end; the stop hook runs them again.

## Amendment after M5: the PR is the sign-off

At the end of a milestone the orchestrator marks it done (milestone file and PLAN.md), pushes and opens the PR without asking. The person reviews and merges it; when they don't approve, or something fails while they merge or test, they say so in a later session. The orchestrator does not watch the PR or offer to.

## Amendment after M7: loading and repeated checks

- **`CLAUDE.md` imports `AGENTS.md`** (`@AGENTS.md`). It used to only link to it, and Claude Code does not load `AGENTS.md` when there is a `CLAUDE.md`, so sessions saw the rules only if they chose to open the file.
- **Orchestrator rules are a skill** (`.claude/skills/milestone/SKILL.md`), loaded when a milestone is worked on instead of by every agent.
- **One full check per task.** The stop hook is the full typecheck, lint and unit test run; implementers run only targeted tests before it, and the orchestrator runs all suites once on the milestone branch.
- **CI** runs on pull requests and on pushes to `main`, no longer twice for a branch with an open PR.
