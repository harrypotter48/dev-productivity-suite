# Frozen test boundary — 009-cdk-template
> Status: frozen (B1..B3) · Delegated by the owner: "si sigue autonomo hasta k este todo implementado y los test en verde" (2026-12-09).

- Confirmed base: `665a45c` (docs: plan and tasks), on `feat/009-cdk-template`, not merged. Checked with `node specs/scripts/check-frozen-tests.mjs --base 665a45c --red 8353b8f`.
- Approved red: `8353b8f` (`test(red): 009-cdk-template B1..B3 ...`). Red by missing module in B1, B3 (run-check and runner) and by behavior in B2 (6 failing tests). All 54 scenarios are covered (`check-scenarios --strict --tests src`).
- B4 (README, evidence) has no tests of its own.

| Path | SHA-256 in approved red |
|---|---|
| `src/domain/rules/cdk-template/cdk-template.test.ts` | `d99ce1f440c3daabb063379ea58b5fd2404b16ba8a1b11d5738c14de1eb465f1` |
| `src/infrastructure/config/CheckConfigLoader.cdk.test.ts` | `ffa3a73cd901c62a990a4162acd8f26d22ea655514bf927c074b98cf41968150` |
| `src/application/queries/run-check.cdk.test.ts` | `22970ad7abe021463bdebfe5e29fa4635740041e5ae6663d5254d125a13aa142` |
| `src/infrastructure/synth/ProcessSynthRunner.test.ts` | `e2a34dfd51557fda84b7f0442faacada4acb9aa2f59b3cf106c5b060d141f0cf` |

## Amendments to older frozen tests
- AMEND-009-A (approved with the plan, 2026-12-09): `src/infrastructure/cli/commands/discovery.test.ts` expects 11 rule types instead of 10 (`RF-15.H1`, `RF-15.E1` of 006) because `cdk-template` joins the catalog. Separate `test(amend):` commit.
