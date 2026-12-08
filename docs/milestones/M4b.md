# M4b – Tune the floor-plan prompts on built layouts

Status: **on hold** until full facits exist (draft plan, not yet approved; the questions under Planning notes are still open). Milestone branch: `claude/amazing-cannon-fru3y9` (this session's branch; task branches `m4b/t<k>-<slug>` merge into it).

From PLAN.md: The floor-plan pass's prompts were written before we had full ground truth. Now a layout traced or corrected in the app can be exported as a full facit ("Exportera facit"), so the prompts can be tuned against exactly what a person built.

- **Input:** the person supplies plan images and, for each, the layout they built in the app on top of it, exported as a full facit and added to `evals/floorplan/manifest.json`. Split the plans into a tuning set and a held-out set before any tuning starts.
- **Finer scores:** extend `score.ts` for full facits with per-item matching, so a prompt change shows what it fixed and what it broke: wall recall and precision (matched within a distance and angle tolerance, in image widths), wall thickness error, opening recall, kind accuracy and position error along the wall, and room polygon IoU. Unit tests for each.
- **Visual diff:** for every run, write an image to `evals/results/raw/` with the facit and the result drawn over the plan in two colours, so a person and an agent can see the misses at a glance.
- **Tuning loop:** change the prompts, `aiHints` and examples in `packages/ai-passes` (not the schemas or the merge code unless a score shows they are the cause), run `pnpm eval floorplan` on the tuning set, read the diffs, repeat. Each run records a prompt version (a hash of the prompt text) in `floorplan.csv`, so the summary compares prompt versions as well as models. Keep a budget per tuning session and stop at it.
- **Guard:** a change is kept only if it doesn't make the held-out set worse. The final prompts run on the held-out set and both providers kept after the provider review, and the results go in the summary.
- Note the main changes and why in `evals/floorplan/README.md`; an ADR only if the pass's structure changes (e.g. a new pass step).

**Done when:** on the tuning set the wall, opening and room scores improve clearly over the current prompts, the held-out set is no worse on any score, and a typical estate-agent plan needs fewer fixes in the app than before (checked by the person on one plan not in either set).

## Planning notes (agents skip)

Where we start:

- All eight facits in `evals/floorplan/facit/` are `level: "light"` (rooms, doors, scale, rotation read by hand). The full-facit schema (`FullFacit`), its export (`floorToFacit`, "Exportera facit" in a dev build) and `wallLengthError` exist since M4, but no full facit has been made yet, so no geometry score has ever been computed.
- The plan images are git-ignored (`floorplans/`) and are not in this cloud container; nor are the provider keys. Every eval run therefore happens where the images and keys are: the person's machine (a local Claude Code session, or the person running the commands), unless the images are copied here.
- `score.ts` scores rooms by name, door count, scale, rotation, room area and total wall length. Nothing matches walls or openings item by item, and nothing intersects polygons (no clipping library in the repo).
- `@napi-rs/canvas` is already an evals dev dependency (it renders PDFs), so the visual diff needs no new dependency.
- The floor-plan pass's prompt text lives in `packages/ai-passes/src/floorplan/prompt.ts` (`LOCATE_*`, `FLOORPLAN_*`, `TILE_NOTE`); `floorplanPass.prompt` puts them together. The floor-plan pass uses no `aiHints` today (only the photo pass does), so "aiHints" here means only what is in those strings, plus examples if we add any.
- Holdout noise: model output is not deterministic, so "no worse" needs a noise estimate (decision 6).
- Haiku 5.5 costs about $0.004 per plan, so money is not the limit; the limits are the person's time making facits, Gemini's free-tier daily quota (20 requests per model per day, about 3–4 plans' worth with tiles) and agent context.

Options considered: one-to-one wall matching (rejected: the model reports a wall straight through its openings and the editor may split a wall at a T-junction, so counts of segments differ for correct answers; coverage by length is robust to splits, decision 2); rasterising rooms on a canvas for IoU (works without a dependency but is approximate and is custom geometry; a tiny clipping library is the tried and tested choice, decision 4).

Questions for the person at approval:

1. Which plans get full facits? Recommended: all eight existing plans (upgrading their light facits; their images are on your machine) plus four or more new ones, at least half estate-agent drawings, for 12+ in all.
2. Where do eval runs happen? Recommended: in a Claude Code session on your machine, where `floorplans/` and `supabase/functions/.env` are. This session builds T1–T2 here; T3–T5 run there.
3. Is `polygon-clipping` (MIT, ~15 kB, no dependencies) as an evals-only dev dependency OK (decision 4)?

## Design decisions for this milestone (approve with the plan)

1. **Facits and the split.** Each plan in the manifest gets `set: "tune" | "holdout"` (required once the first full facit exists; the light-only plans keep scoring as today). The split is made in T3 before any prompt change, by the orchestrator, stratified by `source` (estate-agent listings vs housing-company sheets) so both sets have both kinds, about two thirds tuning, and committed. The runner takes `--set tune|holdout` (default: all), and the CSV records `set`. Upgrading a light facit to full keeps its hand-read `totalArea` and `ceilingHeight` (`floorToFacit` leaves them `null`; the person or the orchestrator copies them over). The plan the person checks at the end (Done when) is in neither set and is not added to the manifest until after.
2. **Walls: coverage by length, with tolerances in image widths.** A found wall and a facit wall _agree_ along the part where the found centreline is within `WALL_DISTANCE = 0.01` image widths of the facit centreline and their directions differ by at most `WALL_ANGLE_DEG = 5`. `wallRecall` = facit wall length covered by agreeing found walls / total facit wall length; `wallPrecision` = found wall length covered by agreeing facit walls / total found length. Coverage is computed per wall as intervals along it (projected and merged), so one long found wall over two facit pieces counts fully. `wallThicknessError` = length-weighted mean absolute relative thickness error over agreeing pairs. `wallsMissed` and `wallsExtra` count facit / found walls less than half covered, for the log and the diff. Constants live in `score.ts` and the README.
3. **Openings: matched one to one by centre.** Each opening's centre (wall `a` + direction × (`offset` + `width`/2)) in image widths; pairs are formed greedily by smallest centre distance, within `OPENING_DISTANCE = 0.02` image widths, regardless of kind. `openingRecall` = matched / facit openings; `openingPrecision` = matched / found; `openingKindAccuracy` = same kind / matched; `openingPositionError` = mean distance between matched centres projected onto the facit wall, in image widths; `openingWidthError` = mean absolute relative width error. The existing `doorsFound` stays. Found openings' walls come from the drafts' `wallId`.
4. **Rooms: polygon IoU with `polygon-clipping`.** Rooms are paired one to one by IoU (greedy, largest first, minimum 0.1), independent of name. `roomIoU` = mean IoU over facit rooms, unmatched facit rooms counting 0, so it measures both finding and shaping rooms. Found rooms with no closed polygon (`ai.room-open`) count as unmatched. Existing name/type scores stay. The library goes in `evals` only (dev dependency); core is not touched.
5. **Visual diff.** For every plan of a run, `evals/results/raw/<date>-<plan>-<model>-<mode>.png`: the plan page faded to 30 %, the facit in one colour (walls as thickness-wide bands, openings as ticks across them, room outlines) and the result in another, items that did not match (decision 2–4) drawn thicker, the crop box dashed, and a legend with the prompt version and the scores. The image is downscaled to at most 2000 px on the long side so an agent can read it. Two fixed colours that read for colour-blind people (blue `#1f6feb` facit, orange `#e8590c` result). Drawing lives in `evals/floorplan/diff.ts` and takes the same image-width geometry the scores use (no second conversion).
6. **Prompt version and the guard.** `promptVersion` = the first 12 hex digits of SHA-256 over the system and text of every prompt the floor-plan flow sends (locate; floor plan whole and as a tile), as built by the passes' own `prompt` functions on a fixed dummy input, so anything those functions add counts. Computed in `evals` (Node `crypto`), recorded per CSV row, and the summary has one column per provider · model · mode · prompt version (only the latest three prompt versions per model, so the table stays readable; older ones stay in the CSV). The guard: before tuning, the current prompts run three times on both sets; a score's _noise_ is the largest difference between those runs' set means. A change is kept only if no holdout score's set mean is worse than the baseline mean by more than its noise. `pnpm eval compare <versionA> <versionB> [--set holdout]` prints the set means side by side and flags each score that got worse beyond the noise; it makes no model calls.
7. **Tuning budget and what may change.** One tuning session = at most 8 eval runs on the tuning set with one provider (Haiku 5.5) and at most one holdout check at the end; it stops there even if not done, and writes what it tried in the README's tuning log. Allowed: the strings in `prompt.ts`, new few-shot text examples, and pass-level hints. Schemas, `merge.ts`, `walls.ts`, `interpret.ts` and validators change only when a diff image and a score show they are the cause, and then as a separate commit naming that evidence.
8. **Final check on both kept providers.** The final prompts run once on the holdout and once on the tuning set on Claude Haiku 5.5 and Gemini 3 Flash (ADR 0010), spread over days if Gemini's free quota requires it, and the summary is regenerated and committed.

## Shared building blocks

| Building block                                                                                                         | Location                                                     | Exists?                                                                     | Used by   |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------- | --------- |
| Image-width geometry of a run and of a full facit (walls with thickness, openings with centre and wall, room polygons) | `evals/floorplan/score.ts` (`PlanReading`, a `facitReading`) | Partly: `PlanReading` has walls without thickness, no openings, no polygons | T1, T2    |
| `promptVersion()`                                                                                                      | `evals/floorplan/prompt-version.ts`                          | No (T0)                                                                     | T2, T3–T5 |
| `set` in the manifest and CSV, `--set` flag                                                                            | `evals/floorplan/facit.ts`, `run.ts`, `evals/run.ts`         | No (T0)                                                                     | T2, T3–T5 |
| `polygon-clipping` dev dependency                                                                                      | `evals/package.json`                                         | No (T0, after approval)                                                     | T1        |

## Tasks

Common acceptance for every task:

- `pnpm typecheck && pnpm lint && pnpm test` pass.
- New logic has unit tests (hand-built readings and facits; no model calls in tests).
- The implementer's pre-finish checklist (`.claude/agents/implementer.md`) is done.
- No UI changes in this milestone, so no e2e test is needed.

### T0 – Setup (orchestrator)

- Extend `PlanReading` (`readingFromDrafts`) with wall thickness, openings (centre, wall direction, kind, width) and room polygons, all in image widths, and add `facitReading(full)` producing the same shape from a full facit; unit tests including a round trip `floorToFacit` → `facitReading` against `readingFromDrafts` of the same floor's drafts.
- `promptVersion()` with a test that it changes when any prompt string changes and not otherwise.
- `set` in `ManifestPlan` (optional until T3), the `--set` flag and the `set` and `promptVersion` CSV columns.
- `polygon-clipping` in `evals` devDependencies.

### T1 – Item-matched scores

- **Depends on:** T0
- **Touches:** `evals/floorplan/score.ts`, `evals/floorplan/match.ts` (new), `evals/floorplan/run.ts` (columns only), `evals/test/**`, `evals/floorplan/README.md` § Scores
- **Model:** sonnet
- **Review:** no
- **Read:** decisions 2, 3, 4; `evals/floorplan/README.md` § Scores, § Full facit
- **Goal:** the scores of decisions 2–4 for full facits, as CSV columns, with the unmatched items returned for T2's diff.
- **Acceptance:** unit tests for each score: exact match gives recall, precision and IoU 1 and errors 0; a facit wall split in two against one found wall gives recall 1; a found wall 6° off or 0.02 image widths away does not agree; a missing wall lowers recall by its length share; an extra wall lowers precision; a door found as a window counts in recall but not kind accuracy; an opening shifted 0.03 is unmatched; a room drawn half size gives IoU 0.5; an open room counts 0; light facits leave every new column empty. The README's score table lists the new columns and tolerances.
- **Out of scope:** the summary (T2), drawing (T2), prompt changes.

### T2 – Visual diff, prompt versions in the summary, compare

- **Depends on:** T1
- **Touches:** `evals/floorplan/diff.ts` (new), `evals/floorplan/run.ts`, `evals/summary.ts`, `evals/compare.ts` (new), `evals/run.ts`, `evals/test/**`, `evals/floorplan/README.md`
- **Model:** sonnet
- **Review:** no
- **Read:** decisions 5, 6; `evals/floorplan/README.md` § Running, § Summary
- **Goal:** every run writes the diff PNG; the summary splits by prompt version and set; `pnpm eval compare` prints the guard.
- **Acceptance:** a test renders a diff for a small hand-built facit and reading and checks the PNG's size and that pixels of both colours are present where expected; summary tests for the prompt-version columns (latest three per model) and the set split; compare tests for the noise rule (worse beyond noise flagged, within noise not). README sections updated.
- **Out of scope:** prompt changes.

### T3 – Facits, split and baseline (person, then orchestrator; on the person's machine)

- The person exports full facits for the agreed plans ("Exportera facit"), copies them into `facit/` and adds new plans to the manifest. The orchestrator checks each parses and looks right in a diff image drawn against itself, copies hand-read fields from the light facits, makes the split (decision 1) and commits it.
- Baseline: three runs of the current prompts on both sets with Haiku 5.5, summary and the noise per score recorded in this file.

### T4 – Tuning sessions (orchestrator, on the person's machine)

- Tuning sessions within the budget of decision 7, each ending with a holdout check through `pnpm eval compare`. Kept changes and the reason for each go in `evals/floorplan/README.md` § Tuning log; reverted ones get one line saying what was tried. Stop when the tuning-set wall, opening and room scores are clearly better (each improved by more than its noise) or after three sessions, whichever is first, and report.

### T5 – Final runs and the person's check

- Decision 8's runs, summary committed, results below. The person imports one new estate-agent plan (in neither set) in the app with the old prompts (a build from before T4, or the baseline runs' raw output viewed with the diff) and the new, and judges whether it needs fewer fixes (Done when).

## Order and parallelism

One agent at a time (ADR 0005). T0 → T1 → T2 here in the cloud session; T3 can start on the person's side (making facits) in parallel, since it needs only the app. T3 → T4 → T5 run where the images and keys are.
