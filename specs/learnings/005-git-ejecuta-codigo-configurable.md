---
type: learning
status: current
tags: [seguridad, git]
source: "specs/archive/005-check-adoption/"
updated: 2026-11-30
---
# Git puede ejecutar programas configurados por el usuario o por el repositorio

> Una herramienta que lee repositorios ajenos debe invocar Git sin shell y con las opciones que desactivan los puntos de ejecución: `core.fsmonitor`, los convertidores de texto (`textconv`) y los controladores de diff externos.

## Symptom
Al listar archivos o calcular un diff, se ejecuta un script que no es de la herramienta, a veces con efectos visibles (un archivo marcador) y siempre con tiempo y entorno ajenos.

## Cause
La configuración del repositorio (`fsmonitor`) y los atributos (`diff=...` con `textconv`) pueden apuntar a programas arbitrarios; Git los lanza al leer el índice o producir un diff.

## Solution
Llamar a Git con `-c core.fsmonitor=false`, y en los diffs `--no-ext-diff --no-textconv`; pasar los argumentos como lista (no por shell); validar que una referencia aportada por el usuario no empiece por `-`.

## How to detect it
Test con un convertidor configurado que escriba un archivo marcador y comprobar que no existe tras ejecutar la herramienta.
