# Tasks — Feature <NNN> <name>

> Spec: `./spec.md` · Plan: `./plan.md` · Rules: `docs/features/README.md` §4–§6
>
> **Format:** `- [ ] T### [P] [USn] verb + object — files: … · verify: … · role: exec | expert | orch`
> **[P]** parallel-safe (different files, no unfinished dependency) · **⛔** on the CLAUDE.md approval list — stop for a human go
> Tick a box only after its `verify:` passed. Never renumber. Convergence phases are appended at the very bottom.

## Phase 0 — Foundation

Only what blocks every story. Keep it thin.

- [ ] T001 <verb + object> — files: `<path>` · verify: `<command>` · role: <exec>

## Phase 1 — US1 <title> (P1) 🎯 MVP

**Goal:** <what this story delivers>
**Independent test:** <copied from spec>

- [ ] T002 [P] [US1] Write failing test for US1/AC1 — files: `<tests/…>` · verify: test fails for the expected reason · role: exec
- [ ] T003 [US1] <verb + object> — files: `<path>` · verify: `<command>` · role: exec
- [ ] T004 [US1] <verb + object> — files: `<path>` · verify: `<command>` · role: expert

**Checkpoint:** independent test passes → cut PR (≤ ~300 lines; split if larger).

## Phase 2 — US2 <title> (P2)

**Goal:** <…>
**Independent test:** <…>

- [ ] T005 [US2] <…> — files: `<path>` · verify: `<command>` · role: exec

**Checkpoint:** independent test passes → cut PR.

<!-- One phase per user story, in priority order. -->

## Phase N — Close-out

- [ ] T0## Update `docs/DB_MAP.md` / `docs/ARCHITECTURE.md` where touched — verify: diff matches plan §3–§5 · role: orch
- [ ] T0## Write ADR for <decision> (if plan §6 says so) — files: `docs/DECISIONS.md` · verify: ADR merged · role: orch
- [ ] T0## Update traceability row in `CLAUDE.md` §15 — verify: row present · role: orch

## Coverage

Fill before implementing. Every source needs a task; every task needs a source.

| Source | Tasks | Status |
|---|---|---|
| FR-001 | T003 | covered |
| US1/AC1 | T002, T003 | covered |
| Edge: <case> | T004 | covered |
| SC-001 `[build]` | T00# | covered |
| plan: `<path>` | T003 | covered |

## Convergence log

| Round | Date | Run by | Verdict | Findings C / H / M / L | Tasks appended |
|---|---|---|---|---|---|
| | | | | | |

<!-- Converge appends "## Phase C<n> — Convergence YYYY-MM-DD" below this line. Its only other write is one row in the Convergence log above. Nothing else above this line is ever edited by converge. -->
