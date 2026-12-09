# El-karta – Prototype Plan

> Working name (repo: `el-karta`, Supabase project: `el-karta-dev`). Browser-based tool that creates a simple 3D model of a home, office or warehouse from a floor-plan image, documents its electrical installation (distribution boards, breakers, outlets, switches, lights) and wires it up, so anyone can click an outlet and see its breaker. It must scale from one villa with 15 breakers to a multi-floor office or a large warehouse with several sub-panels and thousands of devices. Built modular so the same core can later map network cabling and devices (racks, patch panels, switches, access points, printers), and so AI agents can read and reason about the data. Everything AI produces is a **suggestion** the user can accept, edit or reject.

Terminology: "panel" in code = distribution board (elcentral); "sub-panel" = undercentral.

## Design principles

1. **Tried and tested over clever.** Use established, widely used libraries and patterns whenever one fits. Write custom code only when nothing proven exists, and record why in a short ADR.
2. **Built to be extended.** New domains (network, furniture, fire alarm, HVAC), new views, new AI passes and new agent tools are added as plugins or registrations, not by editing the core.
3. **Generalize on the second use.** When a new feature resembles an existing one, refactor the existing feature into a generic, shared version and use it for both. Never copy-paste a feature and tweak it. (Examples: the rack view reuses the panel view's generic slot-container; every AI pass uses the same pipeline.)
4. **Maintainable.** Strict types, small modules, one way of doing each thing, consistent naming. The schema is the single source of truth: types are derived from Zod schemas, DB types are generated.
5. **Agents first.** This codebase is developed mainly by AI agents:
   - Keep code comments to a minimum. Only comment a non-obvious *why*; never restate what the code does.
   - Put conventions in `AGENTS.md` (with `CLAUDE.md` pointing to it) and decisions in short ADRs in `docs/decisions/`, not in comments.
   - Enforce rules with tooling (lint rules, import boundaries, type checks, CI), not with prose.
   - Prefer self-explanatory names and types over explanations.
6. **AI suggests, people confirm.** AI never writes to the model. Every AI result is validated, shown as a suggestion (ghosted), and only becomes data when a person accepts it. Every item records where it came from.
7. **The LLM handles meaning; deterministic code handles geometry.** LLMs read labels, room types, dimension text and connectivity, and count visible things. Code computes and validates positions, lengths, scale and topology.
8. **Detect first, suggest second.** El-karta documents what exists. Things seen in photos or on plans beat rule-based guesses, and guesses are never shown as facts.
9. **Honest data.** An unknown cable route must never look like a known one.

## How to work on this (instructions for Claude Code)

- Work **one milestone at a time**, in the order given under Milestones (not by number). When a milestone is done: run typecheck, lint and tests, commit, then stop and summarize what was built, what's left and any decisions you made.
- Follow the design principles above. When you generalize an existing feature, say so in the summary.
- **Import boundaries:** `packages/core` never imports from plugins, apps or data adapters. Plugins depend on core only. This is enforced by lint (M0). Milestone 14 (network plugin) is the test: it must not require changes to `packages/core`.
- Write unit tests for all model, geometry, graph, validator and agent-tool logic. UI tests only where cheap.
- **Respect the performance budget** (below) from M6 onward. Test against the large synthetic projects, not just the small house.
- Ask before adding a large dependency or changing the data model in a breaking way.
- All database changes go through migrations in `supabase/migrations/`. Never change the schema by hand in the dashboard.
- Never put the service role key or AI provider keys in client code or in git. Use `.env.local` (git-ignored) and Supabase secrets.
- UI text in Swedish via i18n keys, so it can be translated later. Code and identifiers in English.

## Goals

1. Very simple to use for a homeowner, an electrician or a facility manager, on a phone or laptop.
2. Go from a floor-plan image to a usable, editable 2D/3D model in minutes.
3. Click any outlet, light or breaker and immediately see everything on that circuit, in the floor plan, the 3D view, the panel view and the circuit list, including which sub-panel and main panel feed it, and which switch controls a light.
4. Map circuits quickly on site with a "turn off a breaker, tap what went dead" mode, which also works in large areas.
5. Use photos of rooms, the distribution board and its breaker list to speed up documentation, always with user review.
6. Scale from one house to large commercial buildings without changing the model.
7. Modular: electrical is the first domain plugin; network is the second.
8. Several people can sign in and work on the same building, ideally on different floors at the same time.
9. AI agents (an in-app assistant and external agents via MCP) can query the data and help troubleshoot, within strict safety limits.

## Non-goals (for now)

- Exact 3D cable routing, AR, live multi-user editing, payments, customer organizations.
- Reconstructing 3D geometry from ordinary photos. The space comes from the floor plan; photos refine features, openings and ceiling heights.
- CAD/BIM import (DWG, DXF, IFC). Planned for later; the prototype takes images and PDFs.
- Replacing safety checks, electrical design or a licensed electrician. The app is documentation and decision support, and says so in the UI.

## Tech stack

| Area | Choice | Why |
| --- | --- | --- |
| Repo | pnpm workspaces monorepo | Shares model, plugin logic, validators and agent tools between web app, MCP server and Edge Functions |
| Language | TypeScript (strict) everywhere | One language across browser, Node and Deno |
| Web app | Vite + React | Standard, fast, well known to agents |
| Routing | React Router | Proven, simple |
| UI components | Tailwind CSS + shadcn/ui (Radix) | Accessible, consistent, components live in our repo |
| Forms | react-hook-form + Zod resolver | Same schemas for forms and data |
| i18n | i18next + react-i18next | Standard; Swedish first |
| App state | Zustand + Immer (with patches for undo/redo and sync) | Proven pattern for editors |
| Server state | TanStack Query | Caching, retries, loading states for Supabase calls |
| Schemas | Zod; TS types via `z.infer`; JSON Schema generated from Zod for AI structured output | Single source of truth for data, forms, DB documents and AI output |
| Graph | graphology | Proven graph library; tracing and traversal not hand-rolled |
| 2D editor | Konva (react-konva) | Canvas-based, built for interactive editors with thousands of shapes, hit testing and touch |
| PDF floor plans | pdf.js | Renders a chosen PDF page to an image |
| 3D view | react-three-fiber + drei | Standard Three.js for React; instanced meshes for devices |
| Offline cache | Dexie (IndexedDB) | Proven IndexedDB wrapper, good for sync queues |
| PWA | vite-plugin-pwa (Workbox) | Installable, works offline |
| Backend | Supabase: Postgres, Auth (magic link, PKCE), Storage, Edge Functions, RLS | One service for everything, EU region |
| AI | Provider-agnostic adapter in Edge Functions (Gemini, Claude, OpenAI); model chosen per AI pass in config | Swap providers or models without touching the passes; keys stay server-side |
| MCP | Official MCP TypeScript SDK | Standard protocol for external agents |
| Testing | Vitest, Playwright (smoke), pgTAP via `supabase test db` (RLS), AI eval harness (see AI pipeline) | Covers logic, UI flows, security and AI quality |
| Code quality | ESLint (incl. import boundary rules) + Prettier, `tsc --noEmit` | Rules enforced by tools |
| CI | GitHub Actions: typecheck, lint, test, build on every push | Guards agent-written code |
| Hosting | GitHub Pages for the static web app, deployed by GitHub Actions; Supabase for everything else | Free, no extra service; easy to move to Vercel/Cloudflare Pages later (see Hosting) |
| Dependency updates | Dependabot | Keeps dependencies current with small, reviewable PRs |
| Error tracking (later) | Sentry | Standard |

Shared packages are plain ESM TypeScript with no Node- or browser-only APIs, so they run in the browser, in Node (MCP server) and in Deno (Edge Functions, via the import map in `supabase/functions/deno.json`, which maps npm dependencies such as `zod` and `graphology` to the same versions as the rest of the repo).

### Environment variables

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...        # anon/publishable key only, never the service role key
VITE_BASE_PATH=/                  # /el-karta/ on GitHub Pages
# Supabase secrets (never in the client): GEMINI_API_KEY, ANTHROPIC_API_KEY (as needed)
```

### Hosting (GitHub Pages)

The web app is fully static, so GitHub Pages works. The setup:

- **Deploy:** a GitHub Actions workflow builds `apps/web` on every push to `main` and publishes it with `actions/deploy-pages`. CI must pass first.
- **Base path:** the site lives at `https://<user>.github.io/el-karta/`, so Vite's `base` and React Router's `basename` come from `VITE_BASE_PATH`. Moving to a custom domain or another host later means changing only this value.
- **Deep links:** GitHub Pages has no rewrites, so the build copies `index.html` to `404.html`. Any URL then loads the app, and React Router takes over.
- **Auth:** use the Supabase PKCE flow (`flowType: 'pkce'`) and add both `http://localhost:5173` and the Pages URL as redirect URLs in Supabase Auth.
- **PWA:** the manifest's `start_url` and `scope` and the service worker follow the base path.
- **Build-time config:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_BASE_PATH` are GitHub Actions variables. The anon key is designed to be public; RLS protects the data.
- **Limits to know:** there is one site, so no preview deploy per branch. Test branches locally, and on a phone with `pnpm dev --host` over the same Wi-Fi. A private repo needs a paid GitHub plan (Pro or Team) to use Pages; on a free plan the repo must be public. The published site itself is always public, which is fine because all data is behind sign-in.
- **Move later** to Vercel or Cloudflare Pages when preview deploys or a custom domain with headers are needed; nothing else in the stack changes.

## Performance budget

Measured on a mid-range laptop and a recent phone, using the synthetic projects from M1:

| Project | Size | Open | Select + highlight circuit | 2D pan/zoom |
| --- | --- | --- | --- | --- |
| Small (villa) | 2 floors, 150 devices | < 1 s | < 100 ms | smooth |
| Medium (office) | 5 floors, 2,000 devices, 4 sub-panels | < 2 s | < 150 ms | smooth |
| Large (warehouse/office block) | 10 floors or 20,000 m², 8,000 devices, 15 sub-panels | < 4 s | < 250 ms | smooth on laptop, usable on phone |

## Architecture

```
apps/
  web/
    src/
      app/              # routing, providers, layout
      features/
        auth/
        projects/       # project list, create, share
        floorplan/      # 2D editor (walls, openings, rooms, zones, grid, scale)
        containers/     # generic slot-container view (panels now, racks later)
        list/           # circuit list, search, CSV/PDF export
        bulk/           # multi-select, array placement, naming templates, CSV import
        mapping/        # phone mapping mode
        view3d/
        suggestions/    # generic review UI for AI suggestions (ghosted items, accept/edit/reject)
        ai-import/      # floor plan, photo and board import flows
        assistant/      # in-app assistant chat (M16)
      plugins/
        power/          # UI parts of the power plugin
        furnishing/     # UI parts of the furniture plugin (M9)
        network/        # M14
      ui/               # shadcn components, shared UI
      i18n/
  mcp/                  # MCP server (M15)
packages/
  core/                 # schemas, geometry (placement resolution), graph, plugin interface,
                        # repository interface, validators, migrations, generator
  plugin-power/         # device types, connection kinds, validation, label templates, suggestion rules
  plugin-furnishing/    # M9
  plugin-network/       # M14
  data-supabase/        # SupabaseRepository, usable from web, MCP and Edge Functions
  ai-passes/            # pass definitions: input selection, prompt, output schema, validator, merge (M4+)
  agent-tools/          # agent tool definitions shared by MCP server and in-app assistant (M15)
supabase/
  migrations/
  functions/
    _shared/            # AI provider adapter, auth helpers, rate limiting, usage logging
    ai-pass/            # one function that runs any registered pass from packages/ai-passes
    assistant/          # M16
  tests/                # pgTAP RLS tests
  seed.sql
evals/                  # AI eval sets: input images + hand-traced ground truth + scoring
docs/
  decisions/            # short ADRs
AGENTS.md
CLAUDE.md               # points to AGENTS.md
```

A plugin is split in two: domain logic in `packages/plugin-*` (usable by agents and server code) and UI in `apps/web/src/plugins/*`.

### Hierarchy

`Project (site) → Building → Floor → Room or Zone → Wall / Opening / Device`

- A project can contain several buildings (e.g. office + warehouse on one site).
- Rooms have a name and a **type** (kitchen, bathroom, hallway, bedroom, living room, laundry, office, warehouse, technical room, other); room type drives suggestion rules and label matching.
- **Zones** (named areas, e.g. "Rack aisle 3", "Loading bay") suit open warehouses. Both rooms and zones are polygons; a zone may overlap rooms.
- **Openings** (doors, windows, open passages) sit in a wall, with hinge side and swing for doors.
- Optional **grid lines** per floor (A–Z / 1–n), as used in commercial drawings, so devices can be located as "C4".

### Database (prototype)

Keep JSON documents for speed of development, but **one document per floor** so large buildings save quickly and several people can work on different floors without conflicts. Building-wide data (buildings, panel feeds between floors, risers) lives on the project.

```sql
create table projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users default auth.uid(),
  name text not null,
  kind text not null check (kind in ('home', 'office', 'warehouse', 'other')),
  data jsonb not null,             -- ProjectData: buildings + cross-floor connections
  schema_version int not null,
  version int not null default 1,  -- optimistic locking
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table floors (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects on delete cascade,
  building_id text not null,
  name text not null,
  sort_order int not null,
  data jsonb not null,             -- FloorData
  schema_version int not null,
  version int not null default 1,
  updated_at timestamptz not null default now()
);

create table project_members (
  project_id uuid references projects on delete cascade,
  user_id uuid references auth.users on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  primary key (project_id, user_id)
);

create table attachments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects on delete cascade,
  floor_id uuid references floors on delete cascade,
  storage_path text not null,      -- '<project_id>/<attachment_id>.<ext>' in bucket 'project-files'
  kind text not null check (kind in ('floorplan', 'photo', 'panel_photo', 'breaker_list')),
  region jsonb,                    -- what the image shows: { roomId?, wallIds?, deviceIds?, note? }
  created_at timestamptz not null default now()
);

create table ai_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects on delete cascade,
  user_id uuid not null references auth.users default auth.uid(),
  pass text not null,              -- 'floorplan' | 'photo' | 'panel' | 'wiring' | ...
  provider text not null, model text not null,
  input_tokens int, output_tokens int, images int,
  validation_retries int not null default 0,
  status text not null,            -- 'ok' | 'invalid' | 'error' | 'rate_limited'
  created_at timestamptz not null default now()
);
```

- **RLS:** a user can read a project and its floors if they are a member; write if owner or editor. The same rule applies to `attachments`, `ai_runs`, storage objects under `project-files/<project_id>/`, and every table added later. Creating a project also creates the owner's membership row (trigger or RPC).
- **Agents run as the user:** AI passes, the assistant and the MCP server always query with the signed-in user's JWT, so RLS applies to them too. The service role key is never used for user data.
- **Loading:** opening a project loads the project document and all floor documents (a few MB is fine), then builds one in-memory graph so circuits can be traced across floors.
- **Saving and sync (one mechanism for online and offline):** every edit is an Immer patch. Unsaved patches are kept in a Dexie queue per floor. A save writes the floor with `where id = $1 and version = $2`, then increments `version`. If no row matched, someone else saved first: load the latest version, **replay the queued patches on top of it**, and save again. Patches that no longer apply (e.g. the device was deleted by someone else) are shown to the user to resolve, never silently dropped. Offline work in the mapping mode uses exactly the same queue.
- **Schema evolution:** every document has a `schemaVersion`; `packages/core` has a migration function per version step, applied on load and covered by tests.

### Data model

Defined as Zod schemas in `packages/core`; the types below are what `z.infer` produces. Lengths in metres.

```ts
type Pt = { x: number; y: number };
type Vec3 = { x: number; y: number; z: number };

type ProjectData = {                                   // projects.data
  schemaVersion: number;
  buildings: { id: string; name: string }[];
  crossFloorConnections: Connection[];                 // e.g. main panel (floor 1) -> sub-panel (floor 3)
};

type FloorData = {                                     // floors.data
  schemaVersion: number;
  elevation: number;
  height: number;                                      // default ceiling height: 2.4 home, 3.0 office, 8-12 warehouse
  scale?: { source: "dimension_text" | "user" | "ai_estimate"; metresPerPixel: number };
  background?: { attachmentId: string; pdfPage?: number; offset: Pt; rotation: number };
  grid?: { xLines: { label: string; pos: number }[]; yLines: { label: string; pos: number }[] };
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  zones: { id: string; name: string; polygon: Pt[]; provenance: Provenance }[];
  devices: Device[];
  connections: Connection[];
};

type Provenance = {
  status: "manual" | "detected" | "suggested" | "confirmed";
  source?: string;          // "floorplan:<attachmentId>", "photo:<attachmentId>", "rule:<ruleId>", "user"
  confidence?: number;      // 0-1, from AI or rule; shown in review, not used as fact
};

type Wall = { id: string; a: Pt; b: Pt; thickness: number; height?: number; provenance: Provenance };
type Opening = {
  id: string; wallId: string; kind: "door" | "window" | "passage";
  offset: number;           // metres from wall point a to the opening's near edge
  width: number; height: number; sill?: number;
  hinge?: "left" | "right"; swing?: "in" | "out";
  provenance: Provenance;
};
type Room = { id: string; name: string; type: RoomType; polygon: Pt[]; ceilingHeight?: number; provenance: Provenance };

type Placement =                                       // relative placement; absolute position is derived
  | { kind: "wall"; wallId: string; offset: number; height: number; side: "left" | "right" } // offset in metres from wall point a
  | { kind: "ceiling"; roomId: string; at: Pt }
  | { kind: "floor"; at: Pt; rotation?: number; size?: Vec3 }
  | { kind: "container"; parentId: string; slot: number };                                  // breaker in panel, switch in rack

type Device = {
  id: string;
  domain: string;           // plugin id: "power" | "furnishing" | "network" | ...
  type: string;             // plugin-defined: "outlet", "switch", "light", "breaker", "desk", ...
  label: string;            // e.g. "UC2-F14" or "Kök uttag 3"
  roomId?: string; zoneId?: string;
  placement: Placement;
  count?: number;           // e.g. 2 for a double outlet
  props: Record<string, unknown>; // validated by the plugin's schema
  ports: Port[];
  provenance: Provenance;
  attachmentIds?: string[];
};
type Port = { id: string; domain: string; kind: string; label?: string };

type RouteCertainty = "verified" | "traced" | "inferred" | "unknown";
type Connection = {
  id: string; domain: string;
  kind: string;             // "circuit" (breaker -> devices), "feeder" (panel -> sub-panel), "control" (switch -> light), "ethernet", ...
  fromPortId: string; toPortId: string;
  provenance: Provenance;   // who created the link and whether a person confirmed it
  route?: { floorId: string; points: Vec3[]; certainty: RouteCertainty }[]; // physical path; absent = unknown
  attachmentIds?: string[];
};
```

- `packages/core/geometry.ts` resolves a `Placement` to an absolute position. Placement relative to walls survives wall edits, and is the format AI passes return, which is easier for an LLM than raw coordinates.
- Openings and wall-placed devices store `offset` in metres from the wall's start. If a wall is shortened, items beyond the new end are flagged for review instead of moving silently.
- A circuit is not a separate entity: **a breaker is the circuit**, and its circuit label is a breaker prop. The circuit list is derived from breakers and their `circuit` connections.
- `control` connections (switch → light) are not followed when tracing power, but are shown when a light or switch is selected.
- Ids are globally unique (UUIDs), so a connection can point at a port on any floor.

### Plugin interface

```ts
interface DomainPlugin {
  id: string;
  name: string;
  deviceTypes: DeviceTypeDef[];        // label key, icon id, allowed placements, default height, default ports, props schema
  connectionKinds: ConnectionKindDef[];
  traceKinds: string[];                // connection kinds followed when tracing
  validate(model: Model): Issue[];
  labelTemplates?: LabelTemplate[];
  containerTypes?: ContainerTypeDef[]; // device types shown in the generic slot-container view (panel, rack)
  suggestionRules?: SuggestionRule[];  // deterministic rules, M13
  aiHints?: AiHints;                   // vocabulary and examples for AI passes (e.g. what outlets look like, Swedish breaker labels)
  agentKnowledge?: AgentKnowledge;     // domain facts and safe troubleshooting steps for the assistant (M16)
}
```

Tracing uses graphology over all floors: upstream (outlet → breaker → sub-panel → main panel) and downstream (panel → everything it feeds). All views highlight from the same selection state.

## AI pipeline

Every AI feature is a **pass** defined in `packages/ai-passes` and run by one Edge Function (`ai-pass`). Adding a pass means registering a definition, not writing a new function.

```ts
interface AiPass<In, Out> {
  id: string;                                   // "floorplan", "photo", "panel", "wiring"
  model: ModelChoice;                           // provider + model, from config
  selectContext(project: Model, input: In): Context; // only the relevant subset of the model and images
  prompt(context: Context): Prompt;
  outputSchema: ZodType<Out>;                   // also sent as JSON Schema for structured output
  validate(out: Out, project: Model): Issue[];  // deterministic checks
  toSuggestions(out: Out, project: Model): Suggestion[]; // relative placements resolved by geometry code
}
```

Every run: select context → call the model with structured output → parse with Zod → run the validator → if there are errors, send them back to the model **once** → return suggestions (still with any remaining issues flagged) → user review in the generic suggestions UI. Every run is logged to `ai_runs`.

| Pass | Input | Output | Milestone |
| --- | --- | --- | --- |
| Floor plan | Plan image or PDF page | Walls, openings, rooms with names and types, dimension text, scale | M4 |
| Photo detection | Photo + the room/wall it shows + that room's walls, openings and features + 1–3 earlier photos of the same room | Detected features with wall-relative placement; opening and ceiling-height corrections | M11 |
| Panel | Panel photo(s) + photo of the breaker list | Breakers with number, rating, poles, type and label | M12 |
| Wiring | Breakers + named, typed rooms + features | Suggested breaker → device and switch → light links, with reasons | M12 |

**Validators (deterministic):** room polygons close and don't self-intersect; openings fit inside their wall; references point at existing ids; placements resolve inside the room; heights are plausible for the device type; scale is consistent across several dimension texts, and door widths fall in a normal range (about 0.7–1.0 m) as a sanity check.

**Context, not everything:** a pass gets the subset that matters (the selected room and its neighbours, existing features there, the most relevant earlier photos), not the whole building. This keeps cost, latency and confusion down in large buildings.

**Provider adapter:** `packages/ai-providers` exposes one interface (`generateStructured({ model, system, messages, images, schema })`, ADR 0007). Anthropic (Claude Haiku 5.5, the default) and Gemini (the fallback for outages) are implemented (ADR 0010); other candidates are in `docs/research/2026-11-ai-providers.md`. Each pass picks its model in config: a fast, cheap vision model for photo detection; a stronger model for panel and wiring reasoning if evals show it's needed. The adapter handles retries with backoff on rate limits (429), per-user rate limiting and usage logging.

**Data and provider terms:**
- During testing, use only test data (our own homes, made-up or public floor plans). Free tiers of some providers (e.g. the Gemini API free tier) may use prompts and images to improve their products.
- Before any customer data is uploaded: switch to a paid tier whose terms exclude training on our data, set a budget cap with the provider, and check the provider's current terms for EEA users and GDPR.

**Evals (`evals/`):** for each pass, a set of inputs with hand-made ground truth and a scoring script, run on demand (not on every push, because it costs money). The floor-plan set starts with about 20 real plans, scored on room count, room names and types, wall-length error, opening count and scale error. Track results per provider and model so model choices are based on numbers.

## UX principles

- **Draw in 2D, place and adjust in either.** Walls, rooms and openings are drawn on the floor plan; walls, doors, windows and passages can also be moved and resized in 3D with gizmos (M9b). Devices can be placed and moved in 2D and in 3D (M9g). Both views edit the same data through the same edit operations. Choosing "what this photo shows" can be done by tapping a room or wall in either view, via the shared selection.
- One selection state shared by every view: select something anywhere and it's highlighted everywhere, and the view jumps to the right floor.
- **Suggestions look different:** suggested and detected items are ghosted with their source and confidence, and have accept / edit / reject actions, individually or in bulk. Confirmed and manual items look normal.
- Touch first: large targets, a maximum of 3 taps to place a single device, works one-handed.
- **Mobile first, and the viewport holds still.** Layouts are designed for a phone first and widened for desktop. Nothing outside the canvas (save status, hints, errors, panels opening) may change the size or position of the 2D canvas or the 3D view while someone is editing.
- Light and dark themes, following the system by default, with a toggle that is remembered.
- **Bulk is normal in commercial buildings:** placing 40 lights in a row or numbering 48 breakers must take seconds, not minutes.
- Search is always one tap away: find a device by label, room, zone or grid position ("C4").
- Route certainty is visible: verified = solid, traced = solid with a tolerance band, inferred = dashed, unknown = no route drawn at all. A route the app computes along the walls (M10) is always inferred, labelled as a guess, and never saved unless a person confirms it.
- A short, permanent note in the app: El-karta is for documentation and planning; work on the fixed installation must be done by an authorised electrician.

## Milestones

Done: M0–M7, M9, M9b, M9c, M9d, M9e, M9f, provider review, M11. **Order from here:** M9g → M8 → M10 → M9h → M12 → M13 → M14 → M15 → M16. M4b is on hold until the person has exported full facits; it then goes in at the next milestone boundary (its draft plan is `docs/milestones/M4b.md`). M9 and M11 came first, so each says what it pulls forward from the milestones it skipped.

### M0 – Scaffold
pnpm monorepo with the structure above; Node and pnpm versions pinned (`.nvmrc`, `packageManager`). Vite + React + TS strict, Tailwind + shadcn/ui, React Router, i18next, ESLint with import-boundary rules + Prettier, Vitest, PWA. `AGENTS.md` (conventions, commands, boundaries, "minimal comments" rule), `CLAUDE.md` pointing to it, `docs/decisions/` with ADR 0001 recording this stack. GitHub Actions: CI (typecheck, lint, test, build) on every push, and deploy to GitHub Pages from `main` as described under Hosting. Dependabot configured. Supabase CLI initialised, local stack runs, `.env.example` committed, `.env.local` git-ignored.
**Done when:** `pnpm dev`, `pnpm test`, `pnpm build`, `pnpm lint` and `supabase start` work, CI is green, a lint error appears if `core` imports from a plugin, and the empty app shell loads on a phone from the GitHub Pages URL, including a deep link and after reload.

### M1 – Core model, geometry, graph and generator
In `packages/core`: Zod schemas (hierarchy, walls, openings, rooms, zones, grid, placements, provenance), placement resolution, model validators, schema-version migrations, plugin interface and registry, graphology-based tracing (upstream/downstream, across floors), `Repository` interface with an in-memory implementation, patch-based edit operations, synthetic project generator (small/medium/large). Zustand + Immer store with undo/redo in the web app.
**Done when:** unit tests cover placement resolution (including walls being moved and shortened), the validators, adding/removing devices and connections, tracing across floors and through sub-panels, schema validation and migration, undo/redo, replaying patches on a changed document (including a patch that no longer applies), and tracing in the large synthetic project runs within budget.

### M2 – Supabase: auth, projects, floors, storage
Migrations for `projects`, `floors`, `project_members`, `attachments`, `ai_runs`, storage bucket `project-files`, RLS policies and the owner-membership trigger. pgTAP tests for RLS. Magic-link sign-in with PKCE, working both locally and on GitHub Pages. `packages/data-supabase` with `SupabaseRepository` (load project + all floors, save per floor with version check and patch replay, list, create), used through TanStack Query. Project list with kind (home/office/warehouse). Share a project by adding a user as editor (by email, via an RPC). Generated DB types.
**Done when:** two users can sign in, see the same project, edit different floors at the same time without conflicts, and the pgTAP tests prove a non-member gets nothing back.

### M3 – 2D editor: space
Konva-based editor. Upload a floor plan image or PDF (pick the page; stored in Supabase Storage) as a floor's background. Scale: enter one known measurement by clicking two points. Draw and edit walls (polyline with snapping, thickness, optional height), openings (door/window/passage on a wall, width, height, sill, hinge side, swing), rooms (polygon, name, type, optional ceiling height) and zones. Optional grid lines. Add/switch/reorder floors and buildings. Pan/zoom with mouse and touch, viewport culling. Autosave per floor with debounce.
**Done when:** an estate-agent villa plan and a PDF office plan can be traced by hand in minutes, including doors and windows, and the editor stays smooth with the large synthetic project.

### M4 – AI pipeline and floor plan import
Provider adapter (start with one provider; Gemini free tier with test data only is fine), `packages/ai-passes` with the pass interface, the `ai-pass` Edge Function, validate-and-retry-once loop, `ai_runs` logging. Floor plan pass: walls, openings, rooms with names and types, dimension text → scale (fallback: user measurement). Generic suggestions UI (ghosted overlay; accept/edit/reject, per item and in bulk). Large drawings are split into tiles and merged by code. Eval harness in `evals/` with the first 20 plans and hand-traced ground truth.
**Done when:** the eval scores are recorded per model, a typical Swedish estate-agent plan gives a usable model that needs only minor fixes, and a bad AI result can always be rejected and drawn by hand instead.

### M5 – Power plugin: devices, panels, switches
`packages/plugin-power` + UI. Device types: main panel, sub-panel, breaker (rating, e.g. 10/16/25 A; 1- or 3-pole; phase L1/L2/L3; type MCB/RCD/RCBO; circuit label), outlet (single/double/triple, earthed or not, outdoor), 3-phase outlet, switch (single, double, dimmer), ceiling light, wall light, emergency light, junction box, fixed equipment (machine, charger, HVAC unit). Toolbar to place devices on walls, ceilings or floor using wall-relative placement. Connection kinds: `circuit`, `feeder`, `control`. Panel view built on a **generic slot-container component** (`features/containers`). Panel hierarchy tree. Connect devices to a breaker (one or many); connect a switch to the lights it controls. Validation: unassigned devices, lights with no switch, panels with no feeder, simple phase imbalance warning.
**Done when:** a villa and the medium office project can be fully modelled, including a sub-panel on another floor fed from the main panel and switches controlling lights.

### M6 – Linked highlighting, search and lists
Selecting a device, breaker, panel or list row highlights the full circuit in the plan, the 3D view (M9), panel view, tree and list, and jumps to the right floor. Upstream path shown. Selecting a light shows its switch and vice versa. Global search by label, room, zone and grid position. Circuit list (gruppförteckning) per panel with filters; export as CSV and a print-styled page for PDF.
**Done when:** clicking an outlet in the large synthetic project shows its full upstream path and every device on that circuit, in 2D and 3D, within the performance budget.

### M7 – Bulk tools

Status: **done** (`docs/milestones/M7.md`).

Multi-select (box select, shift/long-press). Copy/paste. Array placement (row or grid with spacing). Naming templates with auto-increment (e.g. `UC2-F{n}`). Bulk assign to a breaker. CSV import of an existing circuit list (panel, breaker, rating, description) to create the panel view. Build these as generic operations on devices, not power-specific code.
**Done when:** 40 lights in a row can be placed, named and assigned in under a minute, and an existing circuit list in CSV becomes a panel view.

### M8 – Phone mapping mode (offline)
Flow: choose a breaker → "I've switched it off" → tap every device that went dead → confirm. Tap on the plan, or in a **list filtered by room/zone** (faster in big open areas). Create a device on the spot by tapping its position. Works offline, using the same patch queue and replay as normal saving. Build the flow generically ("choose a source, mark what's affected") so it can later map network ports too.
**Done when:** one circuit can be mapped on a phone in about a minute in a basement with no signal, and shows up on the laptop afterwards.

### M9 – 3D view and furniture
Walls extruded from the 2D plan using wall, room and floor heights; doors and windows cut out as openings; floors stacked; devices as instanced icons at their resolved positions (generic markers per device type until M5 adds the power icons); orbit/zoom on touch and mouse. Show one floor, a few floors, or all (exploded view). Clicking in 3D uses the same selection state as the 2D editor, so selecting a wall, room or device in one view selects it in the other; tapping a room or wall in 3D is also how M11 picks what a photo shows. Small `plugin-furnishing` (desk, table, shelf, rack shelving, cabinet, bed, sofa as simple boxes) to make rooms recognisable; it must need no core changes. Comes before M5 and M6, so circuit highlighting in 3D is part of M6.
**Done when:** an item selected in 2D is selected in 3D and the other way round, the large synthetic project stays usable in 3D on a laptop, and the furniture plugin was added without touching `packages/core`.

### M9b – Direct editing: overlay panel, gizmos, wall moves
Comes before every other remaining milestone. Four changes to the editor:
- **Overlay side panel.** On desktop the side panel (tool and selection panels) floats over the right edge of the viewport instead of taking a column beside it, so opening a tool or selecting something never shrinks or re-fits the 2D canvas or the 3D view. Phones keep the bottom sheet.
- **Screen-relative node snapping.** The reach for snapping to wall ends, midpoints and polyline points is a fixed number of screen pixels at every zoom level; it no longer grows with wall thickness when zoomed in.
- **Move a wall along its normal.** A new interaction: drag a selected wall (or use the move-wall tool on any wall) and it slides perpendicular to itself; the walls joined to it keep their direction and stretch or shrink to stay connected. One undoable edit.
- **Gizmos in 3D, openings selectable in 3D.** Doors, windows and passages are drawn in their cut-outs (door leaf, glass pane, invisible pick volume for passages) and can be selected in 3D. A selected wall gets gizmos to move it along its normal, drag its ends and set its height; a selected opening gets gizmos to slide it along the wall and to move each edge (width), the top (height) and, for windows, the sill. 2D gets the matching handles for opening width. Changes preview live and commit as one edit on release.

**Done when:** opening a tool panel on a laptop leaves the canvas size and view untouched; node snapping covers the same screen distance at any zoom; moving a wall keeps every joined wall connected and is undone in one step; a window can be selected, moved and resized in 3D on a phone and a laptop, and the change shows in 2D.

### M9c – Wall editing fixes: face handles, detaching ends, thickness gizmo
Comes first among the remaining milestones. Three changes to wall editing, in 2D and 3D, all built on the M9b handle and gizmo code (no second copy of drag, snapping or preview logic):
- **Move handles on the wall faces.** The 2D move-along-normal arrow sits on the centre line today, so a thick wall hides it when zoomed in. Put one handle just outside each face (centre line ± thickness/2 plus a fixed screen-pixel gap), at the wall's midpoint, so it stays visible and grabbable at any zoom. 3D already places its move gizmos on the faces; check that they stay outside the wall at close zoom too.
- **Detach a wall end from a joint.** Joints are implicit: wall ends within `JOINT_TOLERANCE` move together (`cornerAt`). Add a way to move one wall's end on its own: a "Lossa" action on a selected corner (pick which wall's end comes free; on desktop, a modifier key while dragging also works). The freed end then drags alone and snaps like any other point, so dropping it on another end joins it there. No data-model change: a joint is still only coincident ends. Undo restores the joint in one step.
- **Thickness gizmo.** A selected wall gets a grip on each face (visibly different from the move arrow). Dragging a face moves that face only: the opposite face stays put and the centre line shifts by half the change, so a face can be laid onto the plan's line while the other stays matched. A modifier (desktop) or a toggle in the wall panel (phone) changes thickness symmetrically instead. The face snaps to other walls' faces and ends with the same screen-relative reach as M9b. Shows the thickness in cm while dragging, previews live (joined corners re-mitre), and commits as one edit. The same grips in 3D. The text field stays.

**Done when:** at full zoom on a 30 cm wall both move handles are visible and work; one wall's end can be pulled out of a three-wall corner while the other two stay joined, and undone in one step; a wall's thickness can be matched to a plan by dragging one face onto the drawn line, on a laptop and a phone, in 2D and 3D, without touching the text field.

### M9e – Mobile-first UI redo, dark mode and better gizmos
Comes first among the remaining milestones: the app is clunky on a phone, and one bug makes editing there almost impossible. No data-model changes; this milestone changes how the app looks and is used, not what it stores.
- **Bug: the editor header grows and moves the canvas.** The floor editor's header (`floor-editor.tsx`) is a wrapping flex row, and the save status changes its text ("Osparade ändringar", "Sparar …", the failed hint on its own line), so on a phone it wraps to a second or third line, the header gets taller and the whole viewport jumps down mid-edit. Fix it first (T0) and keep it fixed by design: the header has one fixed height at every width and state; the save status is a fixed-size icon (with the text as a tooltip / accessible label, and the full text in a menu or toast), and longer messages (failed save, conflicts) open as a toast or a sheet over the canvas, never as extra header lines. An e2e test on a phone viewport asserts the canvas's bounding box stays the same through unsaved → saving → saved → failed.
- **Dark mode.** A theme setting (system / light / dark, default system), stored on the device, with a toggle in the app menu. The shadcn CSS variables already have a `.dark` set; the work is the canvas and 3D colours, which are hard-coded hex values today (`canvas/theme.ts`, feature `colors.ts` files, `view3d/materials.ts`, marker and suggestion styles). Move them into one theme-token module with a light and a dark value per token, read by Konva and three.js and switched without a reload. Keep the meanings fixed across themes: selection, snap, issues, suggestion confidence and route certainty (verified solid, inferred dashed, unknown not drawn) must stay distinguishable and pass contrast checks in both. Plan background images are mostly white, so in dark mode they are dimmed by default (an opacity/dimming control in the background panel, not an inverted image, so the plan isn't misread).
- **A cleaner, mobile-first UI.** Redesign the shell and the editor for a phone held in one hand, then widen to tablet and desktop:
  - One compact top bar (back, project/floor name, floor switcher, 2D/3D switch, save icon, menu); account, sign-out, theme and the safety note move into the menu (the note stays reachable on every page).
  - Tools in a bottom toolbar within thumb reach, grouped (draw, openings, rooms/zones, devices, photo, AI import) with icons and short labels, the active tool clearly marked; secondary tools behind a "more" button rather than a long row.
  - Selection and tool panels in a bottom sheet with snap points (peek / half / full) on phones, so the selected item stays visible above the sheet; the M9b overlay panel stays on desktop. Built once on an established sheet/drawer component (e.g. shadcn Drawer / Vaul), not a second hand-rolled copy.
  - Frequent actions (undo/redo, delete, accept/reject suggestion, done) as large floating buttons; tap targets at least 44 px; no hover-only controls; respect safe areas (`env(safe-area-inset-*)`) and the on-screen keyboard.
  - Project list, project page and floor list redone in the same style: cards, clear primary action, empty states that say what to do next.
  - Consistent spacing, type scale and icon set from the design tokens; one way to show hints (a short dismissable hint near the tool, not paragraphs in the panel).
- **Better gizmos and handles, in 2D and 3D.** Review the M9b/M9c handles and gizmos with the person on a phone and fix what's awkward. Starting points: one visual language shared by 2D handles and 3D gizmos (same shapes and colours per action: move, resize, thickness, height, detach); constant screen size and a generous touch hit area, never hidden inside a wall or behind another handle; always drawn on top of the geometry; only the handles for the current action shown, with a small mode switch when a selection has many; clear hover/pressed/dragging states; the live measurement (length, width, thickness, height in cm) shown next to the handle while dragging and readable over the plan in both themes; snapping feedback that shows what it snapped to. Changes stay on the existing handle, drag and preview code (no second copy).
- **Process.** Before building, the milestone plan includes a short design pass: a few phone and desktop mockups of the editor (2D and 3D, a selection open, a tool active) in light and dark, approved by the person. Record the design tokens, layout rules and the sheet/toolbar components in an ADR, and add the "viewport holds still" and theme-token rules to `AGENTS.md`.

**Done when:** on an iPhone, changing a wall then waiting for the save never moves or resizes the canvas (covered by the e2e test); the theme can be switched between light, dark and system and is remembered, with the 2D canvas, 3D view and every panel readable in both; a person can trace a room, add a door and place an outlet on a phone one-handed without zooming the page or hunting for a control; and a wall's thickness and a window's width can be changed with the gizmos on a phone, in 2D and 3D, on the first try.

### M9d – Align floors
Each floor is drawn on its own plan image, so its plan coordinates have their own origin and rotation, and floors that are stacked in 3D don't line up. Add a per-floor placement in the building and a tool to set it.
- **Data:** an optional `placement: { offset: Pt; rotation: number }` on `FloorData` (plan coordinates → building coordinates; absent = identity), with a schema-version bump and migration. The floor's own walls, devices and background stay in its plan frame, so aligning never rewrites geometry. One function in `packages/core/geometry` maps floor points to building points; the 3D view, cross-floor routes (M10) and agent tools (M15) use it, nothing else does its own transform. Record the choice (stored transform rather than moving every item) in an ADR.
- **Tool:** "Linjera våning" in the floor's panel. Pick a reference floor in the same building (default: the one below); it is drawn as a faded underlay in the 2D editor, transformed into this floor's frame. Pick two point pairs (e.g. two outer corners or the stairwell) on this floor and on the underlay, snapping to wall ends on both; code computes rotation and offset. If the two distances differ by more than a few percent, the scales disagree: say so and offer to rescale this floor instead of hiding the error. Fine-tune by dragging and rotating the underlay, with snapping. Elevation is set in the same panel, defaulting to the reference floor's elevation plus its height.
- **3D:** floors render at their placement. Selecting a floor in the tool highlights both floors in 3D so the match can be checked there.
- One undoable edit per alignment; floors in different buildings are not aligned to each other (site placement is later).

**Done when:** the two floors of our own house, traced from two separately scaled and rotated images, line up in 3D so the outer walls and the stairwell match within about 5 cm; the alignment survives a reload, is undone in one step, and works on a laptop and a phone.

### M9f – Fixes from use: delete a project, downstream highlighting

Status: **done** (`docs/milestones/M9f.md`).

Two small gaps found while using the app. No new concepts; both extend what exists.
- **Delete a project.** There is no way to delete a project today, although RLS already lets an owner delete one (`owners delete projects`) and every table cascades from `projects`. Add `deleteProject` to the `Repository` interface (in-memory and Supabase). The cascade does not reach Storage, so the files under the project's prefix in `project-files` (plan images, photos) are removed too, before the row; if that fails, nothing is deleted and the person is told. In the UI: "Ta bort projekt" in the project's menu on the project list and project page, owners only, with a confirmation that names the project and says what goes (floors, devices, photos) and that it cannot be undone. A member who is not the owner gets "Lämna projekt" instead (removes their own `project_members` row; needs an RLS policy for that). pgTAP: an editor cannot delete the project, the owner can, and a member can leave but not remove others.
- **Highlight downstream, unless a leaf is selected.** Today `powerLinked` lights the whole circuit from its breaker for any device that is not a breaker or panel, so selecting a junction box or the first outlet in a chain lights the rest of the circuit too, and you can't see what that device actually feeds. New rule, by whether the focus feeds anything:
  - **A device that feeds something** (a panel, sub-panel, breaker, junction box, an outlet that loops on to others): the first tap shows **everything downstream of it**, through sub-panels, and nothing else. Tapping the same device again toggles to downstream **plus its upstream parents** (the path to the main panel), still without its siblings on the same circuit; another tap toggles back. The two states look different (the upstream path in the `link.path` tone) and a small label on the highlight says which one is shown.
  - **A leaf** (feeds nothing): keeps the lateral view, its upstream path plus the rest of its circuit, since "what else is on my breaker" is the question there. It has no children, so tapping it again does not toggle.
  - Switch → light control links are shown as today in every state.

  The rule lives in the plugin's `linked`, which gets the mode (downstream / downstream and upstream) as input; the mode is UI state in `linked-store.ts` next to the focus, reset when the focus changes, never saved or undone. A repeated tap on the selected device in 2D, 3D, the panel view, the tree and the lists toggles it, and every view already reads the same set, so they all follow. Unit tests for a chain, a sub-panel, the toggle and a leaf; the large-project highlight stays within its budget.

**Done when:** an owner can delete a project on a phone and it is gone with its files (and a non-owner cannot); tapping a junction box in the middle of a circuit highlights only what it feeds, tapping it again adds its upstream parents without its siblings, in 2D and 3D, while tapping an outlet at the end shows its upstream path and the rest of its circuit and does not toggle.

### M9g – Devices in 3D: symbols, models and placement
Devices are generic coloured markers today (`features/devices/appearance.ts`: a circle, square, diamond or triangle per type, "until its domain brings its own icons"), and they can only be placed in 2D. This milestone gives devices a proper look and makes 3D a place to put them.
- **Symbols in 2D.** Domains register their own appearance through the plugin interface (a symbol per device type, as SVG path data, plus a fallback), and `appearance.ts` becomes the generic resolver with today's shapes as the fallback. `plugin-power` supplies symbols in the style electricians know from Swedish installation drawings (IEC 60617 / SS-EN 60617: light point, wall light, emergency light, single/double/dimmer switch, outlet single/double/triple, earthed and outdoor variants, 3-phase outlet, junction box, panels). Drawn at a constant screen size, tinted by tone or worst issue as now, with the selection and link rings unchanged. Readable in both themes. No core change.
- **Models in 3D.** Low-poly models per type: ceiling and wall lights, emergency light, switches (plate size and rocker count per variant), outlets, 3-phase outlet, junction box, panels as cabinets at their real size. Small GLB files (made for the project or CC0, recorded with their licence) loaded with drei's `useGLTF`, or built from primitives where that is simpler; one `InstancedMesh` per model, so the large synthetic project stays within budget. Real sizes make a switch invisible from across a building, so at a distance (or below a screen-size threshold) a device falls back to its 2D symbol as a billboard; the pick target is never smaller than a touch target. Models face out of their wall, down from the ceiling or up from the floor, as markers do now. Tints, selection and linked highlighting work as they do on markers.
- **Place devices in 3D.** The device tools work in the 3D view: pick a type in the same toolbar, tap a wall face (wall placement on that side, offset and height from the tap), a ceiling or a floor. Ceilings are not drawn, so each room gets an invisible ceiling pick surface at its ceiling height (like the passage pick volume). Heights snap to the type's default and to heights of devices already on that floor ("same as the other switches"). A placed device is moved with gizmos built on the M9b/M9e handle code: slide along the wall, change height, drag onto another wall or the ceiling. Delete, rename and connect use the same panels as in 2D. One edit operation set for both views; no second copy of placement or snapping logic. Bulk tools (array, CSV) stay in 2D.
- Update the UX principle and the 3D view's README; an ADR for the plugin appearance registration and the model/LOD approach.

**Done when:** a person can place a switch beside a door and a ceiling light in a room in the 3D view on a phone in at most 3 taps each, move them in 3D, and see them in 2D as the right electrical symbols; the large synthetic project with real models stays usable in 3D on a laptop; and the furniture plugin still works with its own appearance, without core changes.

### M9h – 3D look: surface materials and ambient occlusion
The 3D view uses flat colours per item kind, so rooms are hard to recognise and depth is hard to read. Two changes, both only in how things look:
- **Surface materials.** Each wall face (left and right, since the two sides face different rooms), each room's floor and, once ceilings are drawn, its ceiling can carry a finish: a material from a small built-in library (painted plaster, wallpaper, wood panel, tiles, brick, concrete; parquet, laminate, vinyl, tiles, carpet, concrete floor) and a colour. Optional fields on walls and rooms with a schema-version bump and migration, and provenance like everything else. Textures are small, shared, CC0 and compressed (licences recorded); the merged wall and slab geometries get UVs and one draw group per material, so a floor stays one mesh. Theme changes still only repaint, never rebuild. Picked in the wall and room panels, and with a "copy finish" action for many walls at once.
- **Pick materials from images.** On a room photo (M11 attachments with `region`), the person taps a spot on a wall or floor in the photo and that surface gets the colour sampled there (a median over a small patch, so one pixel of glare doesn't decide it). The photo pass is extended to suggest the material kind and colour of the surfaces it sees (wall, floor), returned as suggestions in the generic suggestions UI, never applied without acceptance (principle 6). The eval gets material labels on part of the photo set.
- **Ambient occlusion.** Soft shading where walls meet floors and each other, so the space reads in 3D. Start with an established screen-space AO (N8AO through `@react-three/postprocessing`), with gizmos, selection and link highlights drawn after it so they stay crisp; a quality setting (off / low / high) in the view menu, defaulting by device so phones stay smooth. If screen-space AO can't meet the budget on a phone, fall back to cheap baked AO in the wall and slab vertex colours near joints (computed in `geometry/`, pure and tested). Record the choice in an ADR. Works with `frameloop="demand"` and in both themes.

**Done when:** a room of our own house photographed in M11 gets its wall and floor finishes from the photo in a few taps, the 3D view shows them with ambient occlusion along walls and corners, theme changes don't rebuild meshes, and the large synthetic project stays within the 3D performance budget on a laptop and usable on a phone.

### M4b – Tune the floor-plan prompts on built layouts
The floor-plan pass's prompts were written before we had full ground truth. Now a layout traced or corrected in the app can be exported as a full facit ("Exportera facit"), so the prompts can be tuned against exactly what a person built.
- **Input:** the person supplies plan images and, for each, the layout they built in the app on top of it, exported as a full facit and added to `evals/floorplan/manifest.json`. Split the plans into a tuning set and a held-out set before any tuning starts.
- **Finer scores:** extend `score.ts` for full facits with per-item matching, so a prompt change shows what it fixed and what it broke: wall recall and precision (matched within a distance and angle tolerance, in image widths), wall thickness error, opening recall, kind accuracy and position error along the wall, and room polygon IoU. Unit tests for each.
- **Visual diff:** for every run, write an image to `evals/results/raw/` with the facit and the result drawn over the plan in two colours, so a person and an agent can see the misses at a glance.
- **Tuning loop:** change the prompts, `aiHints` and examples in `packages/ai-passes` (not the schemas or the merge code unless a score shows they are the cause), run `pnpm eval floorplan` on the tuning set, read the diffs, repeat. Each run records a prompt version (a hash of the prompt text) in `floorplan.csv`, so the summary compares prompt versions as well as models. Keep a budget per tuning session and stop at it.
- **Guard:** a change is kept only if it doesn't make the held-out set worse. The final prompts run on the held-out set and both providers kept after the provider review, and the results go in the summary.
- Note the main changes and why in `evals/floorplan/README.md`; an ADR only if the pass's structure changes (e.g. a new pass step).

**Done when:** on the tuning set the wall, opening and room scores improve clearly over the current prompts, the held-out set is no worse on any score, and a typical estate-agent plan needs fewer fixes in the app than before (checked by the person on one plan not in either set).

### M10 – Provenance, route certainty and evidence
Provenance shown on everything (manual, detected, suggested, confirmed; source; confidence) with filters such as "show unconfirmed items". Optional drawn cable route on the plan (may continue on another floor) with route certainty and styling. Photo attachments on devices, connections, rooms and walls, with `region` recording what each photo shows (uploaded to Supabase Storage, compressed on the client first).

**Likely route along the walls.** While a circuit is highlighted, connections with no drawn route can show a computed guess at where the cable runs: the shortest path along the walls, not a straight line through rooms. Built in core geometry as a pure function: a routing graph per floor from the wall faces at an install height (default just below the ceiling, set per floor), with vertical drops to each device and wall crossings allowed at a cost (cheaper at openings), searched with an established shortest-path library (`graphology-shortest-path`). Each connection is routed from its upstream device to its downstream device, following the connection graph, so a chain of outlets is drawn as a chain. Between floors the guess only uses a known feeder route or riser; otherwise it stops at the floor and says so. Drawn dashed in the inferred style, in 2D and 3D, with a "Antagen väg" label and a toggle, and never saved (principle 9). "Spara som ritad väg" turns a guess into an editable route with certainty `inferred`; only evidence (M10 photos, the mapping mode) can raise it to traced or verified. A drawn route always replaces the guess. Cached per floor's walls; computing the guess for a large circuit stays within the highlight budget.

**Done when:** a route without evidence can't be shown as verified, any item shows where it came from, each room can carry photos linked to the walls they show, and highlighting a circuit in our own house shows dashed along-wall guesses that a person can save and then adjust.

### Provider review (before M11)
Add `AiProvider` implementations for the shortlist in `docs/research/2026-11-ai-providers.md` (Gemini 3.1 Flash-Lite, Claude Haiku 5.5, Mistral Small 4, and DeepSeek V4.1-Flash on an EU host, never DeepSeek's own API with real data), with a provider switch in config and in `pnpm eval`. Run the floor-plan evals on each and record score, cost per call (from `ai_runs`), latency and failure rate. Check each provider's terms against "Data and provider terms" above.
**Done when:** the floor-plan eval results are recorded per provider and model, and an ADR names the default provider and model per pass and a fallback provider for outages.
**Outcome:** the person chose Claude Haiku 5.5; only the Anthropic provider was added. Haiku is the default for every pass and Gemini 3 Flash the fallback for outages (ADR 0010, results in `evals/results/floorplan-summary.md`).

### M11 – AI: photo detection
**Pulled forward** (because M11 now comes before M5 and M10): from M5, `packages/plugin-power` with the device types photos can detect (outlet, switch, ceiling light, wall light) and placing, moving and deleting devices on walls and ceilings in the 2D editor; from M10, photo attachments with `region` (upload, client-side compression, linked to a room and wall). M5 and M10 then build on these instead of starting over. The eval runs on every provider kept after the provider review.

Photo pass on the M4 pipeline. User takes or uploads a photo and taps the room or wall it shows (2D or 3D). The pass gets that room's walls, openings, features and 1–3 earlier photos of the room, and returns detected features with wall-relative placement, plus suggested corrections to openings and ceiling height. Results appear in the generic suggestions UI.
**Done when:** a photo of a kitchen wall gives correctly typed outlets and switches on the right wall, roughly in the right place, that need only minor moves; eval set of 30+ photos scored for type and count accuracy.

### M12 – AI: distribution board and wiring suggestions
Panel pass: one or more photos of the panel plus a photo of the breaker list (gruppförteckning) → breakers with number, rating, poles, type and label, into the panel view as suggestions. Wiring pass: matches breaker labels (e.g. "Kök uttag", "Sovrum 2", "Belysning hall") to named, typed rooms and their devices → suggested `circuit` links, plus `control` link suggestions (switch → nearest lights in the same room), each with a short reason. Suggested links are dashed until confirmed, ideally with the mapping mode (M8).
**Done when:** for our own house, a photo of a labelled panel and breaker list creates a correct draft panel view, and label-based wiring suggestions are right for most clearly labelled circuits.

### M13 – Rule-based suggestions (checklist)
Deterministic rules in `plugin-power` (`suggestionRules`), run in code, not by an LLM: likely switch beside each door on the handle side at the height of switches already in the model; ceiling light at the room centre, or a grid in large rooms, offices and warehouses; likely outlets from wall length (verify the numbers against SS 437 01 02 before relying on them) with heights copied from existing outlets; room profiles for kitchen, bathroom, hallway, laundry, office and warehouse. Shown as a **checklist of things to verify on site** ("Is there a switch here?"), never as features in the model until confirmed.
**Done when:** for our own house, the checklist catches items that photos missed, and nothing from a rule appears as fact without confirmation.

### M14 – Network plugin (architecture test)
`packages/plugin-network` + UI. Device types: rack, patch panel (24/48 ports), switch (numbered ports, PoE flag), router/firewall, wall data outlet, access point, printer, camera, generic device. Connection kinds: `ethernet` and `patch`. Devices can have both a power port and a network port (a printer is on a circuit and a switch port; a PoE access point is powered by its switch port). Rack view reuses the generic slot-container. Import devices from CSV (name, IP, MAC, type, switch, port). Trace a network path from wall outlet → patch panel → switch port → uplink. Optional `aiHints` so photo detection can find data outlets and access points.
**Done when:** everything works **without changes to `packages/core`**, the database schema or the AI pipeline. If changes were needed, list them and why.

### M15 – Agent tool layer and MCP server
`packages/agent-tools`: one set of typed tools (Zod input/output schemas) used by both the MCP server and the in-app assistant. Read tools first:
- `list_projects`, `get_project_summary`
- `search_devices` (label, room, zone, grid position, type)
- `get_device` (with ports, photos, provenance)
- `trace_upstream`, `trace_downstream`, `get_controls` (switch ↔ lights)
- `get_panel` (breakers, ratings, phases, what each feeds)
- `get_circuit_list`, `get_validation_issues`, `get_unconfirmed_items`

Write tools return a **proposed change** that appears in the generic suggestions UI; agents never write directly.

`apps/mcp`: MCP server using the official TypeScript SDK. Start with stdio for local use (e.g. Claude Code or Claude Desktop). A `login` command signs the user in through the browser (PKCE) and stores the session locally; supabase-js refreshes it, and every query runs as that user so RLS applies. Plugins can register extra tools; the network plugin adds e.g. `trace_network_path`.
**Done when:** from Claude Desktop or Claude Code, an agent can answer "which breaker feeds the printer on floor 3, and what else is on that circuit?" for the medium synthetic project, and cannot see projects the user isn't a member of.

### M16 – In-app assistant and troubleshooting
Edge Function `assistant`: tool use over `packages/agent-tools` through the shared provider adapter, running as the signed-in user, streaming responses. Cap the number of tool calls per answer so a request stays within Edge Function time limits. Chat panel in the app that knows the current selection ("this breaker", "this machine"). New table `events` (project, device, kind, note, created_by, created_at) to log incidents such as "F7 tripped", so the assistant can see history and patterns; RLS like the rest.

Troubleshooting flows:
- **A breaker has tripped:** list everything downstream, separate RCD trips (often an earth fault in one device) from overcurrent trips (overload or short circuit), check recent events on the circuit, and suggest a safe order: unplug everything, reset once, reconnect one device at a time, log what happened.
- **A machine or device has stopped:** trace upstream to its breaker, sub-panel and main panel, check whether other devices on the same circuit or panel are also dead (narrows it to the device, the circuit or the panel), and check three-phase equipment for a single phase that's gone.
- Always end with a **handover summary** for an electrician: what's affected, what was tried, the relevant panel and breaker, and photos, so the electrician arrives prepared.

**Safety rules (non-negotiable), built into the system prompt and checked in evals:**
- Only suggest steps a non-electrician may safely do: identify, unplug, reset a breaker once, observe, log.
- Never guide opening panels, touching the fixed installation, measuring, or repeated resets. Those go straight to "contact an electrician", with the handover summary.
- Burning smell, heat, smoke, visible damage or repeated trips → stop and contact an electrician or emergency services.
- Every answer states which data it relied on, and never presents a suggested, unconfirmed or inferred item as fact.

Evaluation set: 20+ scenarios on the synthetic projects (correct tracing, correct handover summary, safe refusals), run on demand against the model, with the tool logic tested in CI.
**Done when:** the assistant handles the scenario set correctly, never suggests a step outside the safety rules, and produces a usable handover summary for a tripped breaker in the medium office project.

## Later (not in the prototype)

- Exports: glTF/GLB (3D), SVG/PDF (plans), possibly IFC.
- CAD/BIM import: DXF (and DWG converted to DXF), IFC.
- Normalize floor documents into tables when we need cross-project queries (e.g. all panels for a property manager).
- Organizations (electrical firms, facility managers) with many users and roles, and read-only sharing links (QR sticker on each panel).
- Remote MCP server (Streamable HTTP with OAuth).
- Live collaboration via Supabase Realtime.
- More domains: fire alarm, access control, HVAC, lighting control.
- Sensor data (energy meters, smart breakers) feeding `events` automatically.
- GDPR groundwork before real customers: data processing agreement, retention rules for photos, export and deletion of a customer's data, provider terms for EEA users.
- Move hosting to Vercel or Cloudflare Pages for preview deploys and a custom domain.

## Test cases

1. **Our own house:** floor plan → AI model → fixes; photos of each room; panel and breaker list photo; map at least one full circuit with the phone mode; then have someone else answer "which breaker feeds this outlet?" using only the app.
2. **A real office or warehouse we can get access to:** import a PDF floor plan, model the main panel and at least one sub-panel, bulk-place one area's lights, and map one circuit on site.
3. **Assistant:** simulate a tripped breaker and a stopped machine in both, and check the suggested steps and handover summary with an electrician.

Track the time each step takes, and the number of AI requests and tokens per building (from `ai_runs`) to estimate production cost.

## Setup we do by hand before starting

1. Create the GitHub repo `el-karta`. Private needs GitHub Pro or Team for Pages; otherwise make it public.
2. In the repo settings, set Pages → Source to "GitHub Actions", and add the Actions variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_BASE_PATH=/el-karta/`.
3. Create the Supabase project `el-karta-dev` in an EU region; invite each other to the Supabase organization.
4. In Supabase Auth, add `http://localhost:5173` and `https://<user>.github.io/el-karta/` as redirect URLs.
5. Copy the project URL and anon/publishable key into `.env.local`.
6. Before M4: create an AI provider key (e.g. Gemini in AI Studio for testing) and add it as a Supabase secret. Collect about 20 floor plans for the eval set (own homes, public listings used only for internal testing).
7. Install Node (LTS), pnpm, Docker and the Supabase CLI.

## First prompt to give Claude Code

> Read PLAN.md. Implement M0 and M1 only. Then stop, show me the folder structure, test results and how tracing performs on the large synthetic project, and list any decisions or open questions before we continue.
