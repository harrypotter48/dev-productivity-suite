# Tasks — 007-public-ready
## Resume state
Stage: Verify · Approvals: spec approved by the owner 2026-12-02 ("Aprobada, al plan"); plan, blocks B1-B4 approved 2026-12-02 ("Aprobado, a construir").
Authorized blocks: B1-B4 · Current block: none · Current task: T13 (CI y release-please tras el push).
Pending/blockers: none · Next step: el dueño corre yarn build y yarn test, sube la rama y abre el PR.
Review stations: none yet · Approval decision: pending.
References: specs/changes/007-public-ready/spec.md, plan.md; base `main` (v1.1.0, `a45b466`).
Dependencies checked: `jest.config.mjs`, `package.json`, `.github/` (absent), the verified action SHAs in the plan.
Freeze: ver freeze.md (rojo `5641e3a`).

## Functional blocks
### B1 — README and package metadata (RF-1, RF-2, RF-3, RF-7)
Tasks: T1, T2, T3 · Depends on: none.
Done when: the README is in English with the sections and commands of the spec, without placeholders or Spanish text, and `package.json` carries the public repository fields and nothing else changes.
Read: plan Modelo de datos; the current `README.md`.
Preserve: INV-1; `version`, `bin` and `scripts` of `package.json`.
Verify: tests of RF-1, RF-2, RF-3, RF-7.
Reviewers: sdd-reviewer.
- [x] T1. Red tests in `src/__tests__/public-ready-readme.test.ts`. (RF-1, RF-2, RF-3, RF-7) [test · dev-productivity-suite]
- [x] T2. Rewrite `README.md` and add the `package.json` fields. (RF-1, RF-2, RF-3, RF-7) [docs · dev-productivity-suite]
- [x] T3. Run the new tests. (same) [verify · dev-productivity-suite]

### B2 — CI workflow (RF-4)
Tasks: T4, T5, T6 · Depends on: none.
Done when: `.github/workflows/ci.yml` runs install, build and tests on PR and push to `main` with read-only permissions and pinned actions.
Preserve: INV-2.
Verify: tests of RF-4.
Reviewers: sdd-reviewer.
- [x] T4. Red tests in `src/__tests__/public-ready-workflows.test.ts` (CI part). (RF-4) [test · dev-productivity-suite]
- [x] T5. Write `.github/workflows/ci.yml`. (RF-4) [config · dev-productivity-suite]
- [x] T6. Run the tests. (RF-4) [verify · dev-productivity-suite]

### B3 — release-please (RF-5, RF-6)
Tasks: T7, T8, T9 · Depends on: B2 (same test file).
Done when: the release workflow, its configuration and the manifest exist, the tag is `vX.Y.Z` without component, the manifest equals `package.json`, and no secret is referenced.
Preserve: INV-2 to INV-5.
Verify: tests of RF-5, RF-6.
Reviewers: sdd-reviewer.
- [x] T7. Red tests (release part of `public-ready-workflows.test.ts`). (RF-5, RF-6) [test · dev-productivity-suite]
- [x] T8. Write `release-please.yml`, `release-please-config.json` and `.release-please-manifest.json`. (RF-5, RF-6) [config · dev-productivity-suite]
- [x] T9. Run the tests. (RF-5, RF-6) [verify · dev-productivity-suite]

### B4 — Secrets scan, checks and evidence (RF-8)
Tasks: T10, T11, T12, T13 · Depends on: B1 to B3.
Done when: the scanner is tested, runs on this repository over files and history, and its result is recorded; the standard checks pass; the CI result and the first release-please PR are recorded or their absence is.
Preserve: INV-1.
Verify: tests of RF-8; `yarn build`; `yarn test`.
Reviewers: sdd-reviewer.
- [x] T10. Red tests in `src/__tests__/public-ready-secrets.test.ts`. (RF-8) [test · dev-productivity-suite]
- [x] T11. Run the scan on files and history and record the result. (RF-8) [verify · dev-productivity-suite]
- [x] T12. Run `yarn build`, `yarn test` and the scenario checker. (all) [verify · dev-productivity-suite]
- [ ] T13. Record the CI run and the release-please PR once the branch is pushed, or that they were not seen. (RF-4, RF-5) [verify · dev-productivity-suite]

Trace real dependencies; reuse valid evidence. No time-box/internal-task stops. Decisions/blockers/restricted checks→owner; [x] needs evidence, every commit approval. Final full spec/plan/diff/integration review; owner accepts each slice.
