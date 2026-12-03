# Tasks — 008-check-debt
## Resume state
Stage: Build · Approvals: spec approved by the owner 2026-12-03 ("Aprobada, al plan"); plan, D1 and blocks B1-B4 approved 2026-12-03 ("Aprobado, a construir"); AMEND-008-A approved 2026-12-03 ("Sí, AMEND-008-A").
Authorized blocks: B1-B4 · Current block: B1 · Current task: T3 (owner).
Pending/blockers: B1 waits for the owner: `yarn add -D eslint-import-resolver-typescript@^3`, `yarn lint`, then `yarn lint:fix` · Next step: owner runs them and pastes any lint error left.
Review stations: none yet · Approval decision: pending.
References: specs/changes/008-check-debt/spec.md, plan.md; base `feat/007-public-ready` tip (`93a78c6`), branch `feat/008-check-debt`.
Dependencies checked: `.eslintrc.json`, `package.json`, `DevBoosterCLI.ts`, `GitRepositoryChanges.ts`, `introduced.ts`, `layers.ts`, `test-rules.ts`.
Freeze: see freeze.md (red commit).

## Functional blocks
### B1 — ESLint and CI (RF-1, RF-2, RF-3, RF-4)
Tasks: T1, T2, T3, T4, T5 · Depends on: none.
Done when: `.eslintrc.json` has no missing rule and resolves the `.js` imports, `yarn lint` passes after the owner's `lint:fix` (separate `style:` commit), and the CI runs `yarn lint` before the build.
Read: plan Modelo de datos; `.eslintrc.json`; `.github/workflows/ci.yml`.
Preserve: INV-3, INV-6; the test files stay outside the lint.
Verify: tests of RF-1, RF-2, RF-4; owner runs `yarn lint`.
Reviewers: sdd-reviewer.
- [x] T1. Red tests in `src/__tests__/check-debt-lint.test.ts` (config, ESLint API, CI workflow). (RF-1, RF-2, RF-4) [test · dev-productivity-suite]
- [~] T2. Fix `.eslintrc.json` and add the devDependency to `package.json`. (RF-1, RF-2) [config · dev-productivity-suite]
- [ ] T3. Owner: `yarn install` (lock) and `yarn lint`; paste any error left. (RF-1, RF-2) [owner · dev-productivity-suite]
- [ ] T4. Owner: `yarn lint:fix`; commit `style:` apart; suite before and after. (RF-3) [owner · dev-productivity-suite]
- [x] T5. Add the `yarn lint` step to `ci.yml`. (RF-4) [config · dev-productivity-suite]

### B2 — Dead commander actions (RF-5, RF-6)
Tasks: T6, T7 · Depends on: none.
Done when: `DevBoosterCLI.ts` declares `code context` and `git compact` without `action`, `--help` still lists them and `main` still attends them with the same exit codes.
Preserve: INV-1; `main.ts` interception.
Verify: tests of RF-5, RF-6.
Reviewers: sdd-reviewer.
- [x] T6. Red tests in `src/__tests__/check-debt-cli.test.ts`. (RF-5, RF-6) [test · dev-productivity-suite]
- [x] T7. Remove the two `action`s and the unused imports; resolve HW-01 in `specs/baselines/cli.md`. (RF-5, RF-6) [refactor · dev-productivity-suite]

### B3 — Decisions of 006 (RF-7, RF-8, RF-9)
Tasks: T8, T9, T10, T11 · Depends on: none.
Done when: the capability spec states where `extends` resolves from and the error format, `test-rules` warns about `off` rules with cases, and `config` and the `downgrade` notices name the layer that declared the downgrade.
Preserve: INV-2; frozen tests of 006 (`layers.test`, `test-rules`).
Verify: tests of RF-7, RF-8, RF-9.
Reviewers: sdd-reviewer.
- [x] T8. Red tests: `test-rules` warning, layer label and a test that reads the capability spec. (RF-7, RF-8, RF-9) [test · dev-productivity-suite]
- [x] T9. Update the capability spec text (`extends`, error format). (RF-7) [docs · dev-productivity-suite]
- [x] T10. `offRulesWithCases` and the warning in `test-rules`. (RF-8) [feat · dev-productivity-suite]
- [x] T11. `severityLayer` in layers, `config` and `run-check` notices. (RF-9) [fix · dev-productivity-suite]

### B4 — Deleted files in `--base` and `--changed` (RF-10, RF-11, RF-12, RF-13)
Tasks: T12, T13, T14, T15 · Depends on: none.
Done when: the change port returns deleted paths marked `deleted`, a folder or file finding caused by a deletion is introduced and blocks, deleted files have no findings of their own, and `--changed` counts the folder as changed.
Preserve: INV-1, INV-5; one Git call (NFR-2).
Verify: tests of RF-10 to RF-13; demo with a temporary Git repository.
Reviewers: sdd-reviewer.
- [x] T12. Red tests (adapter with a temporary repository, `introduced`, `check --base` integration). (RF-10 to RF-13) [test · dev-productivity-suite]
- [x] T13. `test(amend)` of the frozen RF-14.F1 test of `GitRepositoryChanges.test.ts`, after the owner approves AMEND-008-A. (RF-10, RF-12) [test · dev-productivity-suite]
- [x] T14. `FileChange.deleted` and the `D` branch of `GitRepositoryChanges`. (RF-10) [fix · dev-productivity-suite]
- [x] T15. `introduced.ts` for deletions. (RF-11, RF-12, RF-13) [fix · dev-productivity-suite]

### Close
- [ ] T16. Owner: `yarn build` and `yarn test` full; `check-branch-trace`, `check-frozen-tests`, `check-scenarios --strict`. [verify · dev-productivity-suite]
- [ ] T17. Demo: temporary Git repository, `git rm index.ts`, `check --base`; independent review. [verify · dev-productivity-suite]
- [ ] T18. Acceptance, archive and roadmap HU-8 done. [close · dev-productivity-suite]
