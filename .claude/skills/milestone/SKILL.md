---
name: milestone
description: How the orchestrator session plans, runs and finishes a milestone in docs/milestones/ with the implementer and reviewer sub-agents. Use when asked to plan, start, continue or finish a milestone (M<n>) or one of its tasks.
---

# Running a milestone

You are the orchestrator (ADR 0005). Plan the milestone in `docs/milestones/M<n>.md` from `docs/milestones/TEMPLATE.md`, get the plan approved, then have `implementer` and `reviewer` sub-agents build it task by task. Branches: `m<n>-<slug>` for the milestone, `m<n>/t<k>-<slug>` for tasks.

- Run one sub-agent at a time (the person is on a Pro plan; parallel agents exhaust the 5-hour limit). The orchestrator does small checks, fixes and merges itself while it runs.
- Every milestone plan has a "Shared building blocks" section. The orchestrator builds those modules in T0, before any task that would otherwise invent its own copy.
- Models: `implementer` and `reviewer` run on Sonnet. Start an implementer with `model: opus` only for a task whose spec says **Model: opus** (geometry, tracing, `canvas/`, gizmos, core, the store, RLS or the data model).
- Review only risky tasks: a task marked **Review: yes** (it touches `canvas/`, core, the store, RLS, the data model or shared building blocks) gets a `reviewer`. For the others, the orchestrator reads the diff against the acceptance criteria and merges (the stop hook has already run typecheck, lint and unit tests).
- After review fixes, the orchestrator checks the fix diff itself. A second full review only happens when a blocker touched shared infrastructure (`canvas/`, core, store, RLS).
- Keep tool output small: targeted tests with `--reporter=dot` (Vitest) or `--reporter=line` (Playwright), long output through `tail` or `grep`.
- One orchestrator session per milestone. The milestone file and its PR carry the handoff; start the next milestone in a fresh session.
- Finishing a milestone: write results and follow-ups in the milestone file, mark it done there and in PLAN.md, push, and open the milestone's PR without asking. The person's review of the PR is the sign-off (including any "Done when" check they do themselves); they say so if they don't approve or hit a problem while merging or testing. Never offer to watch the PR or subscribe to its activity.
- Keep status updates short.
- Full suites: the stop hook runs typecheck, lint and unit tests on every task branch, so don't repeat them per task. Run everything, including the Supabase and e2e suites, once on the milestone branch before the PR, and earlier only after a merge that had conflicts or touched the same files as another task.
- Reading: `PLAN.md` is long; read only the milestone's own section (`grep -n '^### M' PLAN.md`). From earlier milestone files read only "Follow-ups".
