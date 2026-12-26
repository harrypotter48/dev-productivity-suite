---
type: learning
status: current
tags: [calidad, testing, configuracion]
source: "specs/archive/014-convenciones-frontend/"
updated: 2026-12-25
---
# Al acotar un análisis a un paquete, acota la respuesta, no lo que puede leer

> Un paquete hereda configuración de la raíz y puede apuntar fuera de sí mismo. El análisis necesita leer todo el repositorio y traducir después el resultado al paquete.

## Symptom
Dos fallos seguidos, cada uno introducido al corregir el anterior: la comprobación termina en error porque no encuentra la configuración base que el paquete extiende, y después una regla que prohíbe un paquete por su nombre deja de avisar, sin ningún error.

## Cause
El primer arreglo limitó al paquete los archivos que veía el resolvedor de alias. El segundo devolvió como ruta relativa lo que antes llegaba a la regla como nombre de paquete, y luego como nombre completo en vez del paquete de un subpath.

## Solution
Resolver contra el repositorio entero, como sin acotar. Traducir solo la respuesta: relativa al paquete si queda dentro; si un alias sale de él, el nombre del paquete con el que se escribió.

## How to detect it
Probar el paquete con: alias propios, sin configuración propia, una que extiende la de la raíz, un import que sale del paquete por alias, exacto y con subpath. Cada caso debe distinguir el resultado correcto de "sin hallazgos".
