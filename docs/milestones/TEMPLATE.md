# M<n> – <title>

Status: **draft, awaiting approval**. Milestone branch: `m<n>-<slug>`.

From PLAN.md: <copy only this milestone's text and "Done when">.

## Planning notes (agents skip)

Survey of where we start, options considered, answers at approval. Implementers and reviewers don't read this section; anything they need goes in a numbered decision below or in their task.

## Design decisions for this milestone (approve with the plan)

1. …

## Shared building blocks

Modules several tasks will need: UI fields, snapping or geometry helpers, validation access, i18n sections, e2e helpers, store additions. For each, say where it lives and whether it already exists. Anything new here is built by the orchestrator in T0, before parallel tasks start.

| Building block | Location | Exists? | Used by |
| -------------- | -------- | ------- | ------- |

## Tasks

Common acceptance for every task:

- `pnpm typecheck && pnpm lint && pnpm test` pass.
- New logic has unit tests.
- UI text is Swedish via i18n keys.
- UI works with touch on a 390×844 viewport, with an e2e test.
- The implementer's pre-finish checklist (`.claude/agents/implementer.md`) is done.

### T0 – Setup (orchestrator)

- Dependencies, routes, and the new shared building blocks above.

### T1 – …

- **Depends on:**
- **Touches:**
- **Model:** sonnet | opus (opus only for geometry, tracing, `canvas/`, gizmos, core, the store, RLS or the data model)
- **Review:** yes | no (yes when it touches `canvas/`, core, the store, RLS, the data model or shared building blocks)
- **Read:** <decision numbers, then ADRs and README sections by heading, e.g. `features/floorplan/README.md` § Handles>
- **Goal:**
- **Acceptance:**
- **Out of scope:**

## Order and parallelism

At most two agents run at a time (ADR 0005). List the order, dependencies first, and which tasks can pair (disjoint Touches).
