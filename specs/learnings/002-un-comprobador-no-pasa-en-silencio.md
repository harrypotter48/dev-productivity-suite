---
type: learning
status: current
tags: [calidad, enforcement]
source: "specs/archive/002-check-structure-rules/"
updated: 2026-11-30
---
# Un comprobador de convenciones nunca debe pasar en silencio

> Cuando no puede leer un archivo, resolver un alias o cargar su configuración, debe fallar con un error claro; devolver "sin hallazgos" convierte un punto ciego en una garantía falsa.

## Symptom
Una frontera entre capas deja de comprobarse porque un alias se resolvió mal (una configuración heredada ilegible, un `extends` ausente) y la ejecución termina en verde.

## Cause
Un `catch` que convierte el fallo en una lista vacía y un respaldo silencioso cuando falta un archivo auxiliar.

## Solution
Propagar el error con el archivo y el motivo (código de salida de error), sin respaldo silencioso; si un archivo declarado no existe, no está versionado o está fuera del repositorio, también es un error. Los límites que se aceptan (lo que no se analiza) se documentan en el conocimiento del módulo.

## How to detect it
Probar cada dependencia del análisis estropeada a propósito (archivo ilegible, referencia rota, directorio ausente) y exigir un error, no un éxito.
