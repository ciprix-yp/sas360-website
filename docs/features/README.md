# Feature Loop

The per-feature cycle that runs inside a planned project: **triage → specify → clarify → plan → tasks → implement → converge → close**.

Adapted from the spec-driven flow in GitHub Spec Kit (MIT), rebuilt around this skill's core rule: `CLAUDE.md` is the single governing contract. There is no separate "constitution" file — a second source of rules is a second thing to drift.

**Contents**
0. [Triage — size decides ceremony](#0-triage--size-decides-ceremony)
1. [Specify](#1-specify--specmd)
2. [Clarify](#2-clarify--updates-specmd)
3. [Plan](#3-plan--planmd)
4. [Tasks + coverage check](#4-tasks--tasksmd)
5. [Implement](#5-implement)
6. [Converge — the verification loop](#6-converge--the-verification-loop)
7. [Close — Converged is not Done](#7-close--converged-is-not-done)
8. [Changing an approved spec](#8-changing-an-approved-spec)
9. [Failure modes](#9-failure-modes)

---

## Governing rules

- **`CLAUDE.md` is the constitution.** Plan and converge check against its gates — working agreement, approval list, security and data, DoD — and against `docs/DECISIONS.md`.
- **One folder per feature:** `docs/features/NNN-slug/` holding `spec.md`, `plan.md`, `tasks.md`. `NNN` is the next free number, zero-padded.
- **The repo carries its own rules.** On the first feature in a repo, copy this file to `docs/features/README.md` and the three templates (`assets/FEATURE_SPEC.md.template`, `FEATURE_PLAN.md.template`, `FEATURE_TASKS.md.template`) to `docs/features/_templates/` as `spec.md`, `plan.md`, `tasks.md`. If the project's `CLAUDE.md` predates this loop, propose adding the Feature loop block to its working agreement (show the diff; don't rewrite the file). Anyone who inherits the project can then run the loop from the repo alone, with or without this skill.
- **Ownership split.** `spec.md` answers *what and why* — the product owner approves it. `plan.md` answers *how* — the implementing agent owns it, inside `CLAUDE.md` and the ADRs. Ask the owner only owner questions.
- **Completion claims are not evidence.** A ticked box, a green build, an agent saying "done" — none of them prove a requirement is met. Converge checks behaviour.
- **Never edit the spec to match the code silently.** Divergence is resolved explicitly (§8).

---

## 0. Triage — size decides ceremony

Classify before writing anything. Say which size you picked and why in one line.

| Size | Signals | Path |
|---|---|---|
| **S** | Fits one PR; no data-model, API, auth or payment change; no new dependency | No folder. Write 3–5 Given/When/Then acceptance criteria in the PR description or task, implement, then run converge against those criteria with an inline report (§6). |
| **M** | Several PRs inside one container; may add a table or an endpoint | Full loop, §1–§7. |
| **L** | Crosses containers, adds an external integration, changes the data model's shape, or contradicts an ADR | First update the project-level docs for the affected part only — `docs/ARCHITECTURE.md`, a new ADR in `docs/DECISIONS.md`, `docs/DB_MAP.md` (sdlc-planner PLAN Steps 2–3, scoped down) — then the full loop. |

If the feature is an unvalidated business bet (nobody asked for it, the value is a guess), it isn't ready for any size: validate it first (roast / cheapest test). A clean spec for something that shouldn't exist is waste with good formatting.

Between two sizes, pick the larger one only if a wrong guess would force a rewrite.

---

## 1. Specify → `spec.md`

Recon first: read `CLAUDE.md`, the related code, and earlier features in `docs/features/`. Ask only about what's genuinely missing. Then write `spec.md` from the spec template.

- **User stories, prioritised P1 / P2 / P3.** Each independently testable and independently shippable: if only P1 ships, it still delivers value. P1 alone is the feature's MVP.
- **Acceptance scenarios** as Given / When / Then, keyed `US1/AC1`. Each must convert into a test name without rewriting.
- **Edge cases:** empty, error, boundary, concurrency, permission-denied — whichever apply, each with the expected behaviour.
- **Functional requirements** `FR-001…` — "The system MUST …". Outcomes only: no framework, table, or component names.
- **Success criteria** `SC-001…` — measurable, technology-agnostic. Tag each `[build]` (verifiable at converge time) or `[outcome]` (only measurable after launch — tracked, never converged).
- **Non-goals** for this feature — the cheapest scope-creep defence there is.
- **Data & compliance:** personal data added or changed, retention, audit trail, fiscal impact. "None" is an answer; a blank is not.
- **Assumptions:** every default chosen instead of asking.

**Unknowns.** Decide a reasonable default and log it as an Assumption. Use `[NEEDS CLARIFICATION: …]` only where a wrong guess would change scope, UX, or a business rule — **at most 3 markers per spec.** Needing more means the request isn't understood yet: talk before writing.

**Ready check:** apply the Definition of Ready in `CLAUDE.md` (§8 Working agreement). Name failing items; don't hide them.

---

## 2. Clarify → updates `spec.md`

Skip only when the spec has no markers and the scan below finds nothing material.

**Ambiguity scan.** Mark each category clear / partial / missing: scope and non-goals · roles and permissions · data and lifecycle (states, uniqueness, volume) · user journeys incl. empty / error / loading states · non-functional (latency, load, availability) · security and privacy · compliance (GDPR, e-Factura, audit) · integrations and their failure modes · retry and conflict behaviour · terminology · testability of every AC · vague adjectives ("fast", "simple", "robust") with no number.

**Questioning rules:**
- A queue of **at most 5 questions for the whole session**, ordered by impact × uncertainty. Drop any question whose answer wouldn't change what gets built or how it's verified.
- **Owner questions only:** scope, priorities, business rules, UX, text the user sees. Technical *how* questions are not asked — the agent decides them in `plan.md` and records why.
- **One question per turn**, multiple-choice where possible, with a recommended option and one line of reasoning. Accepting the recommendation must take one word.
- **Write each answer back immediately:** under `## Clarifications → Session YYYY-MM-DD` as `Q → A`, *and* into the section it affects (replace the marker, tighten the FR or AC). Delete any statement the answer made false.
- Stop early once the remaining questions are low-impact. Unasked or unanswered → becomes an Assumption.

**End state:** zero markers, status `Clarified`. The owner approves → status `Approved`. On M and L features, no plan before approval.

---

## 3. Plan → `plan.md`

From the plan template. Keep it short: the plan exists to make the tasks right and to give converge something to check — not to re-document the architecture.

- **Gate check against `CLAUDE.md` — first, before any design.** Stack and hard constraints respected; nothing on the approval list touched without a ⛔ task; test strategy and DoD reachable; no ADR contradicted. A failing gate is designed away or justified in the Exceptions table. An unjustified violation blocks the plan.
- **Touch-points:** every file or component to create or change. This list bounds converge's search later — be concrete.
- **Data deltas:** tables, columns, indexes, retention rule; migration forward *and* rollback. Updating `docs/DB_MAP.md` is a task, not a hope.
- **Contract deltas:** endpoints, events, webhooks, payload shapes — defined before the code.
- **Decisions:** one line each; anything that outlives the feature becomes an ADR in `docs/DECISIONS.md`.
- **Risks:** what is most likely wrong, and the cheapest early probe (a spike task if needed).
- **Test approach:** which ACs get unit / integration / e2e coverage, per the project's test strategy.

---

## 4. Tasks → `tasks.md`

From the tasks template.

### Task line format

```
- [ ] T012 [P] [US1] Implement invoice-number allocator — files: src/billing/allocator.ts · verify: `pnpm test allocator` · role: exec
```

| Field | Rule |
|---|---|
| `T###` | Sequential across the feature. Never renumbered, never reused. |
| `[P]` | Parallel-safe: touches files no other open `[P]` task in the phase touches, and depends on nothing unfinished. In doubt, leave it off. |
| `[USn]` | Required inside story phases. Foundation and close-out tasks carry none. |
| Description | Verb + object, self-contained: an executor reading only this line plus the referenced spec IDs can do it. |
| `files:` | Exact paths. |
| `verify:` | A command or an observable check. A task with no verification is not a task. |
| `role:` | `exec` — delegable implementation · `expert` — judgment-heavy (auth, payments, migrations, security, user-facing copy) · `orch` — integration, review, cross-task wiring. Map roles to models through the delegation rules in `CLAUDE.md`. |
| ⛔ | Prefix for any task on the `CLAUDE.md` approval list (remote migration, data deletion, secrets, production deploy…). Implementation stops there until a human says go. |

### Structure

1. **Phase 0 — Foundation:** only what blocks every story (migration, shared types, config). Keep it thin; most "foundation" belongs inside the first story that needs it.
2. **One phase per user story, in priority order.** Tests first where the test strategy calls for them — written to fail before the implementation task. Each phase ends with a **checkpoint**: the story's independent test passes, and a PR is cut. Respect the ~300-line PR ceiling — split a phase into two PRs rather than exceed it.
3. **Close-out phase:** the feature-specific DoD items — docs updated, ADR written, `docs/DB_MAP.md`, the traceability row in `CLAUDE.md`.

### Coverage check — before implementing

Fill the Coverage table in `tasks.md`:
- Every `FR`, every `USn/ACn`, every edge case, every `[build]` SC, and every plan touch-point maps to at least one task.
- Every task maps back to at least one of them. A task with no source is scope creep or a missing requirement — decide which and fix the spec or drop the task.
- One name per concept across spec, plan, and tasks.

Fix gaps now. Implementing against an uncovered requirement guarantees an extra converge round later.

---

## 5. Implement

- Work phase by phase. Inside a phase, `[P]` tasks may go to parallel executors; everything else runs in order.
- Tick a box only after its `verify:` passed — never on "should work".
- Stop at every ⛔ task and every checkpoint. At a checkpoint, run the story's independent test; a failing checkpoint is fixed before the next story starts.
- If the spec or plan turns out wrong, stop and resolve it through §8 — don't code around it.
- Commit per task or logical group; one PR per checkpoint.

---

## 6. Converge — the verification loop

Checks whether what was built is what was specified. Run it after implement, and again after every implement round it triggers. It can also be run on its own whenever someone asks "is this feature actually done?".

**Who runs it.** A fresh agent or subagent that did not write the code, given only `CLAUDE.md`, the feature folder, and the repo. The author grading its own work is exactly the failure this step exists to catch. If no separate agent is available, run it in a fresh context and say so in the report.

**Write contract.** Converge never edits code, `spec.md`, or `plan.md`, and never rewrites existing tasks. It writes exactly two things: one row in the Convergence log, and — only if there are findings — one new phase appended at the bottom of `tasks.md`.

### Procedure

1. **Intent inventory** — one key per item: each `FR`, each `USn/ACn`, each edge case, each `[build]` SC, each plan decision and touch-point, plus the `CLAUDE.md` rules that apply to this feature (approval list, security and data, DoD items such as "new behaviour has tests that fail without the change"). `[outcome]` SCs are excluded.
2. **Scope** — the files named in plan touch-points and task `files:`, plus a keyword search for each requirement's concepts. Don't assess beyond that.
3. **Evidence — execute before reading.** Run the test suite, the `verify:` commands, the stories' independent tests. Read code only where execution isn't possible. Re-verify every existing task, ticked or not — a ticked box is a claim.
4. **Classify every gap:**

| Type | Meaning |
|---|---|
| `missing` | Required behaviour absent. |
| `partial` | Exists, but doesn't fully meet the requirement or AC. |
| `contradicts` | Conflicts with the spec, the plan, an ADR, or a `CLAUDE.md` rule. |
| `untested` | Behaviour exists, but no test would fail without it. |
| `unrequested` | Code does something no requirement asked for. Converge doesn't delete — it adds a task to justify or remove. |
| `drift` | Code deliberately diverges from the spec and is arguably better. Not "fixed" in code — raises a spec amendment for the owner (§8). |

5. **Severity:**
   - **CRITICAL** — breaks a `CLAUDE.md` MUST (secret in the repo, approval-list action taken without approval, retention ignored), or a `missing` / `contradicts` gap that breaks a P1 story.
   - **HIGH** — `missing` or `partial` on an FR or AC.
   - **MEDIUM** — `untested` on a P1/P2 story, `partial` on a secondary item, `unrequested` with unclear justification.
   - **LOW** — polish, low-risk `unrequested`.
6. **Report** in the session, before writing anything:

   | ID | Type | Severity | Source | Evidence | Remaining work |
   |---|---|---|---|---|---|
   | F1 | missing | HIGH | US1/AC2 | `pnpm test checkout` — no case for expired card | Handle expired card per AC2 |

   Plus counts: items checked, findings by type, findings by severity.
7. **Append** `## Phase C<n> — Convergence YYYY-MM-DD` at the bottom of `tasks.md`: one task per actionable finding, continuing the `T###` sequence, each carrying its finding ID and source ref (e.g. `[F1 · US1/AC2]`), and ⛔ where the fix hits the approval list. `drift` findings become an owner decision item, not a code task.
8. **Verdict:** `CONVERGED` (no findings above LOW and no open drift) or `NOT CONVERGED — n findings`. Add the round to the Convergence log.

### Loop and circuit breaker

implement → converge → implement → converge … until `CONVERGED`.

Stop and escalate to the human, with the findings table, when any of these happens:
- 3 converge rounds without reaching `CONVERGED`;
- the same finding (same source, same type) appears in two consecutive rounds;
- a fix requires an approval-list action or a spec change.

An agent loop that keeps "fixing" the same gap is spending tokens on a misunderstanding; one human sentence usually ends it.

---

## 7. Close — Converged is not Done

`CONVERGED` means the code matches the spec. The DoD in `CLAUDE.md` still governs: review by someone who didn't write the code, merge, docs, ADRs, acceptance by the owner. Then:
- spec status → `Done`;
- update `CLAUDE.md` §14 Milestones and §15 Traceability if the feature closes a requirement;
- give every `[outcome]` SC a check date (Open Questions or the project tracker).

---

## 8. Changing an approved spec

Specs are living documents, not silently editable ones.

- Any change after `Approved` → a row in the spec's Amendments table (date, change, why, approved by), then update the affected sections.
- Owner-level changes (scope, UX, business rules, priorities) need the owner's yes. Technical changes stay in `plan.md`, with an ADR when they outlive the feature.
- After an amendment: re-run the coverage check and append tasks for the delta — never rewrite completed ones.
- A spec that keeps changing mid-build means clarify was skipped or rushed. Note it for the next feature.

---

## 9. Failure modes

| Failure | What it looks like | Fix |
|---|---|---|
| Ceremony on small work | A three-file folder for a label change | Triage honestly — size S has no folder |
| Spec as implementation | FRs naming tables, frameworks, components | Move the *how* to `plan.md` |
| Self-grading | The agent that wrote the code runs converge and finds nothing | Fresh agent, execution-based evidence |
| Checkbox theatre | Tasks ticked without running `verify:` | Converge re-verifies every task |
| Infinite loop | Round 5, same finding again | Circuit breaker: 3 rounds or one repeat |
| Technical questions to the owner | "Queue or cron?" asked of a non-technical owner | Agent decides in `plan.md`, logs the reasoning |
| Silent drift | Spec says X, code does Y, nobody noticed | `drift` finding → amendment, never a quiet edit |
| Foundation bloat | Phase 0 holds half the feature | Move work into the first story that needs it |
