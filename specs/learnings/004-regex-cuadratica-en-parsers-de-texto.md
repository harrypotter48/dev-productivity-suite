---
type: learning
status: current
tags: [seguridad, performance]
source: "specs/archive/004-check-integrated-rules/"
updated: 2026-11-30
---
# Una expresión regular cuadrática en un parser de texto es un vector de denegación de servicio

> Al quitar comentarios o recortar valores de archivos que escribe otra persona, preferir un recorrido lineal a una regex con espacios y comodines: una sola línea larga puede costar tiempo cuadrático.

## Symptom
Una línea con decenas de miles de espacios en un archivo de ejemplo tarda cientos de milisegundos (y crece al cuadrado) en un parser que debería ser instantáneo.

## Cause
Patrones como "espacios seguidos de una almohadilla y el resto de la línea" retroceden desde cada espacio cuando la almohadilla no aparece.

## Solution
Recorrer la cadena una vez buscando el delimitador y cortar ahí; limitar además el tamaño de lectura. Cubrir con un test que use una entrada hostil grande y un umbral generoso.

## How to detect it
Probar los parsers con una línea de cientos de miles de espacios u otros caracteres repetidos y medir el tiempo.
