---
type: learning
status: current
tags: [calidad]
source: "specs/archive/001-devbooster-check-core/"
updated: 2026-11-30
---
# Cerrar el pipe de salida produce un error asíncrono que cambia el código de salida

> Un `| head` que cierra la lectura hace que la escritura a `stdout` emita un evento `error` (EPIPE) de forma asíncrona; sin un manejador, el proceso termina con un código distinto y un volcado de pila.

## Symptom
`comando | head -1` termina con código 1 y un mensaje "Unhandled 'error' event", aunque el resultado del comando era correcto (código 0).

## Cause
`process.stdout.write` no lanza de forma síncrona: el fallo llega después como evento sobre el stream. Un `try/catch` alrededor de la escritura no lo ve.

## Solution
Registrar un manejador de `error` en `stdout` que ignore EPIPE y relance los demás errores; así el código de salida depende solo del resultado.

## How to detect it
Ejecutar la herramienta con una salida más grande que el búfer del pipe y cerrarla con `head -1`; comparar el código de salida con el de una ejecución completa.
