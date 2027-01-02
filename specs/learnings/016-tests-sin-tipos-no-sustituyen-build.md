---
type: learning
status: current
tags: [testing]
source: "specs/archive/016-plugins-externos/"
updated: 2027-01-02
---
# Los tests que transpilan no comprueban tipos: correr el build antes de dar algo por terminado

> Una suite en verde no dice que el proyecto compile si el runner solo transpila.

## Symptom
Todos los tests pasan y el build falla con un error de tipos.

## Cause
El runner, o un arnés propio, convierte el código sin comprobar tipos.

## Solution
Correr el build o el typecheck junto con los tests antes de cerrar el trabajo.

## How to detect it
Revisar si la configuración de tests comprueba tipos; si no, el build es una comprobación aparte y obligatoria.
