---
type: learning
status: current
tags: [git, seguridad]
source: "specs/archive/005-check-adoption/"
updated: 2026-11-30
---
# Para saber qué archivos y líneas cambiaron, no se parsean los nombres del patch de Git

> Obtener los nombres con un formato sin ambigüedad (`--raw -z`) y leer del patch solo las cabeceras `diff --git` y `@@`; así no importan las comillas, los espacios, los prefijos configurados ni una línea de código que parezca una cabecera.

## Symptom
Los números de línea cambiados salen mal para ciertos archivos: un nombre con comillas, un `diff.noprefix` del usuario o una línea de código que empieza por `++ ` hacen perder o atribuir mal los cambios.

## Cause
Las cabeceras `+++` del patch dependen de la configuración del usuario, se entrecomillan con escapes y pueden confundirse con contenido.

## Solution
Una lista exacta de rutas por un lado (separada por NUL) y, por otro, el patch con bloques por `diff --git` alineados con esa lista; ante un desajuste, tratar el archivo como cambiado por completo. Distinguir un cambio solo de permisos (sin `@@` y sin binario) de un cambio de contenido, y desactivar convertidores y controladores externos de diff.

## How to detect it
Probar con un nombre con comillas, con `diff.noprefix` y `diff.mnemonicPrefix` activos, una línea añadida que empiece por `++ ` y un `chmod` sin otros cambios.
