---
type: learning
status: current
tags: [seguridad]
source: "specs/archive/004-check-integrated-rules/"
updated: 2026-11-30
---
# Las advertencias de un parser de YAML también pueden filtrar texto del archivo

> No basta con capturar los errores del parser: sus advertencias (una etiqueta sin resolver, por ejemplo) se emiten por la salida de errores con fragmentos del archivo y el parser sigue aceptándolo.

## Symptom
Un archivo con una etiqueta desconocida muestra por stderr el nombre de la etiqueta (texto del archivo, que puede contener secretos) y la herramienta continúa como si estuviera bien.

## Cause
Las librerías separan errores y advertencias; las advertencias se registran por defecto y no interrumpen el análisis.

## Solution
Parsear el documento de forma que errores y advertencias queden en el resultado, silenciar el registro y tratar cualquier advertencia como un fallo con un mensaje genérico que no incluya el texto.

## How to detect it
Probar con un documento que contenga una etiqueta no resuelta y comprobar que no sale nada por la salida de errores y que se rechaza.
