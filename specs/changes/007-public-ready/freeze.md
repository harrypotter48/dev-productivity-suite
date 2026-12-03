# Frontera de tests congelados — 007-public-ready
> Status: frozen (B1..B4) · Delegado por el dueño: "sigue autónomo hasta que todo esté terminado" tras aprobar la spec y el plan ("Aprobada, al plan", "Aprobado, a construir", 2026-12-02). No hubo respuesta aparte que aprobara el rojo; el rojo lo observó el agente.

- Base confirmada: `a45b46695609b3d1a2fe84a50694ad060ad85abc` (`main`, release 1.1.0).
- Rojo aprobado: `5641e3a44bd99c7ea81940018fb9781e937de935` (`test(red): 007 B1..B4 ...`). 27 tests: 22 en rojo y 5 que pasan como guardas de regresión (los campos de `package.json` que no deben cambiar y los cuatro chequeos del escáner de secretos, que describen el repositorio tal como está).
- Verificador estándar: `node specs/scripts/check-frozen-tests.mjs --base a45b466 --red 5641e3a` → PASS, 0 problemas, 0 enmiendas citadas. La constitución declara los caminos de tests (`src/**/__tests__/**`).

| Ruta | SHA-256 en el rojo aprobado | Ahora |
|---|---|---|
| `src/__tests__/public-ready-readme.test.ts` | `ff04378fc1c8a48767777cbea2fbc056c889f4cf7b7646889eb0fadc06328ca7` | sin cambios |
| `src/__tests__/public-ready-workflows.test.ts` | `8df93a5a360f1be2a833f8700fa2be3a516195ccaec0dde9b676a659d4dbaf26` | sin cambios |
| `src/__tests__/public-ready-secrets.test.ts` | `6d3e268abc0aff63122cec997dbc65ecb04e87b5cd8e86708a6e0f213210d12f` | sin cambios |

Inmutables durante el resto del cambio; otra modificación necesita un `test(amend)` nuevo aprobado por el dueño.
