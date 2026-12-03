# Frontera de tests congelados — 008-check-debt
> Status: frozen (B1..B4) · Spec, plan y bloques aprobados por el dueño el 2026-12-03 ("Aprobada, al plan", "Aprobado, a construir"). El rojo lo observó el agente: no hubo respuesta aparte que lo aprobara.

- Base: `93a78c6` (cierre de la 007, tip de `feat/007-public-ready`).
- Rojo: `75aeace8356979bd7f6e9d1059f499583928719f`; 49 tests: 20 en rojo, 25 que pasan como guardas de regresión o por el resolver roto (RF-2.E1 y RF-2.F1 hay que revisarlos tras instalar el resolver) y 4 `it.todo` de RF-3, que verifica el dueño.
- Verificador estándar: `node specs/scripts/check-frozen-tests.mjs --base 93a78c6 --red 75aeace` → PASS, 0 problemas, 0 enmiendas citadas.
- Enmienda esperada: AMEND-008-A sobre `src/infrastructure/git/GitRepositoryChanges.test.ts` (RF-14.F1 de la 005), cuando el dueño la apruebe.

| Ruta | SHA-256 en el rojo | Ahora |
|---|---|---|
| `src/__tests__/check-debt-cli.test.ts` | `79d89bdde17c73ba031b9536279b033fe60a2847191bbdf2efc8c6181e521373` | sin cambios |
| `src/__tests__/check-debt-lint.test.ts` | `9e7d3bff356a25e9fb5e1284407af78d71f9683dc274b03985e2a61cde0e7690` | sin cambios |
| `src/__tests__/check-debt-spec.test.ts` | `17e95684787069d2dac6199789970aae3b848c439f2712e0b2b316f742ba41f6` | sin cambios |
| `src/application/queries/check-debt.introduced.test.ts` | `d20a9195fa211c7e2f3e3e880d92be1fe95245f7ddcc003d1a90b37626b3a4ca` | sin cambios |
| `src/application/queries/check-debt.layers.test.ts` | `be81f0baeba1287093f653077ef59fc7ed67c3e3fc4f6dc9eb9729b26e60728e` | sin cambios |
| `src/infrastructure/cli/commands/check-debt.test.ts` | `768537293a22d4230f491cbc136aa0dad5576c57539d9a8c65addb74977ce1fa` | sin cambios |
| `src/infrastructure/cli/commands/check/check.deleted.test.ts` | `fe265adb305f841dd9720761885604b067864bd62e26aeb9ca5ee130ca55be5c` | sin cambios |
| `src/infrastructure/git/GitRepositoryChanges.deleted.test.ts` | `48b7089bc03ed46476ad6e46c9635bb09d96871516ba91bc0a03504ff000be69` | sin cambios |

Inmutables durante el resto del cambio; otra modificación necesita un `test(amend)` nuevo aprobado por el dueño.
