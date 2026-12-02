---
type: learning
status: current
tags: [seguridad, calidad]
source: "specs/archive/001-devbooster-check-core/"
updated: 2026-11-30
---
# Un glob no cruza saltos de línea: un archivo con `\n` en el nombre esquiva el filtro

> Antes de comparar rutas con un glob, neutralizar los caracteres de control del nombre; si no, un archivo con un salto de línea en su nombre queda fuera de cualquier `include` y la regla no lo evalúa sin avisar.

## Symptom
Un archivo cuyo nombre contiene un salto de línea no recibe nunca hallazgos aunque incumpla la regla; la ejecución termina en verde.

## Cause
Las expresiones regulares que generan los globs no hacen coincidir `.` con un salto de línea, de modo que el patrón de ruta no casa con ese nombre.

## Solution
Reemplazar los caracteres de control por un marcador antes de comparar (los patrones no pueden contener esos caracteres, así que no cambia nada legítimo) y escapar el nombre al imprimirlo.

## How to detect it
Probar el filtro con nombres que contengan salto de línea, tabulación y comillas; esperar que se evalúen y se impriman escapados.
