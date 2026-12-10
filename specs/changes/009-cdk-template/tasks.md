# Tasks — 009-cdk-template
## Resume state
Stage: Build · Approvals: spec, plan, blocks and AMEND-009-A approved 2026-12-09.
Authorized blocks: B1-B4 · Current block: none · Current task: T1 (red tests, waiting for the owner to start B1).
Pending/blockers: none · Next step: red tests of B1, then owner approves the red hash.
Review stations: none yet · Approval decision: pending.
References: specs/changes/009-cdk-template/spec.md, plan.md; base `main` at `cbd460d`, branch `feat/009-cdk-template`.
Dependencies checked: `CheckConfig.ts`, `CheckConfigLoader.ts`, `check.schema.json`, `rules/index.ts`, `rules/context.ts`, `catalog.ts`, `presets/builtin.ts`, `run-check.ts`, `commands/check/check.ts`, `discovery.test.ts`.
Freeze: see freeze.md (red commit, not created yet).

## Functional blocks
### B1 — Template analysis (RF-7, RF-8, RF-9, RF-10, RF-11, RF-12)
Tasks: T1, T2, T3 · Depends on: none.
Done when: `analyze` returns, for in-memory templates, the IAM wildcard, administrator and stack-size findings with stack, logical ID and construct path, stable order, and honors `allow` entries.
Read: plan Modelo de datos and Contratos; `rules/finding.ts`; `rules/workspace-deps.ts` as a model of a pure rule.
Preserve: INV-3.
Verify: tests of RF-7.H1, RF-8.*, RF-9.*, RF-10.H1, RF-11.*, RF-12.*.
Reviewers: sdd-reviewer.
- [ ] T1. Red tests in `src/domain/rules/cdk-template/cdk-template.test.ts`. (RF-7..RF-12) [test · dev-productivity-suite]
- [ ] T2. `SynthRunner` port, `StackTemplate` and the `analyze` module. (RF-8..RF-12) [code · dev-productivity-suite]
- [ ] T3. Owner: `yarn test src/domain/rules/cdk-template`; paste any error left. (RF-8..RF-12) [owner · dev-productivity-suite]

### B2 — Rule type, config, preset and catalog (RF-1, RF-2, RF-3, RF-4)
Tasks: T4, T5, T6, T7 · Depends on: B1.
Done when: the loader normalizes `cdk-template` with its defaults, rejects unknown keys and `allow` entries without `reason`, the preset `devbooster:cdk` resolves with 400 and 480, and `list rules` and `explain` show eleven types.
Read: plan Contratos; `CheckConfigLoader.ts` (workspace-deps case); `check.schema.json`; `builtin.ts`; `catalog.ts`; `discovery.test.ts`.
Preserve: INV-1, INV-2.
Verify: tests of RF-1.*, RF-2.H1, RF-3.F1, RF-4.H1.
Reviewers: sdd-reviewer.
- [ ] T4. Red tests in `CheckConfigLoader.cdk.test.ts` and `cdk-discovery.test.ts`. (RF-1..RF-4) [test · dev-productivity-suite]
- [ ] T5. Owner approves AMEND-009-A: `discovery.test.ts` expects 11 types; separate `test(amend)` commit citing it. (RF-4) [owner · dev-productivity-suite]
- [ ] T6. Rule entity, loader case, schema block, preset and catalog entry. (RF-1..RF-4) [code · dev-productivity-suite]
- [ ] T7. Owner: `yarn test src/infrastructure/config src/infrastructure/cli/commands/discovery`; paste any error left. (RF-1..RF-4) [owner · dev-productivity-suite]

### B3 — Synthesis and wiring (RF-5, RF-6, RF-7)
Tasks: T8, T9, T10, T11 · Depends on: B1, B2.
Done when: `devbooster check` with the rule synthesizes into a temporary folder with the time limit, never touches `cdk.out/`, and turns every failure (command, time, missing `cdk.json`, missing port) into a blocking finding with the cause.
Read: plan Contratos and Riesgos; `run-check.ts`; `commands/check/check.ts`; `virtualPorts.ts`.
Preserve: INV-4, INV-5, INV-6.
Verify: tests of RF-5.*, RF-6.*.
Reviewers: sdd-reviewer, security.
- [ ] T8. Red tests in `ProcessSynthRunner.test.ts` (real script, failure, timeout, cleanup) and `run-check.cdk.test.ts` (fake runner, no `cdk.json`). (RF-5, RF-6) [test · dev-productivity-suite]
- [ ] T9. `ProcessSynthRunner` and `evaluateCdkTemplate`, wired into `run-check.ts` and `check.ts`. (RF-5, RF-6) [code · dev-productivity-suite]
- [ ] T10. Owner: `yarn test src/infrastructure/synth src/application/queries/run-check.cdk`; paste any error left. (RF-5, RF-6) [owner · dev-productivity-suite]
- [ ] T11. Owner: `yarn build` and a real run in `apexedge-infra` with `extends: devbooster:cdk`; paste the output. (RF-5, RF-6, RF-12) [owner · apexedge-infra]

### B4 — Documentation and acceptance (all RF)
Tasks: T12, T13, T14 · Depends on: B1, B2, B3.
Done when: the README lists the rule and the preset with the execution warning, the full suite passes, `check-scenarios --strict` and the branch trace pass, and the owner accepts.
Read: plan Decisiones técnicas; `README.md` rule table.
Preserve: INV-1, INV-8.
Verify: scoped suite per block, `check-scenarios --strict`, branch trace; owner runs the full `yarn test` and `yarn lint`.
Reviewers: sdd-reviewer.
- [ ] T12. README: rule row, preset and the warning that the project's synth command runs. (NFR) [docs · dev-productivity-suite]
- [ ] T13. Owner: `yarn test` (full) and `yarn lint`; paste any error left. (all) [owner · dev-productivity-suite]
- [ ] T14. Delivery evidence in the spec, then owner acceptance and archive. (all) [docs · dev-productivity-suite]
