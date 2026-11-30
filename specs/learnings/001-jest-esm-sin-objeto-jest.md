---
type: learning
status: current
tags: [testing]
source: "specs/archive/001-devbooster-check-core/"
updated: 2026-11-30
---
# En Jest con módulos ES nativos no existe el objeto global `jest`

> Con `--experimental-vm-modules` Jest no inyecta `jest` en el ámbito global; usarlo da un error de referencia. `describe`, `it` y `expect` sí existen.

## Symptom
Un test que llama a `jest.fn()` o `jest.spyOn()` falla al ejecutarse con "jest is not defined", aunque compila bien.

## Cause
En modo ESM nativo los globals se inyectan de otra forma: el objeto `jest` hay que importarlo de `@jest/globals`.

## Solution
Importar `jest` de `@jest/globals`, o evitar los espías: un contador manual o un doble simple suelen bastar y no añaden una importación. Los streams (`process.stdout`) se pueden sustituir guardando y restaurando la propiedad.

## How to detect it
Los tests nuevos fallan solo al ejecutarse, no al compilar. Ejecutar los tests acotados apenas se escriben, antes de darlos por buenos.
