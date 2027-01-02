## Clarification — 016-plugins-externos, round 1 (2027-01-02) · Verdict: not ready
Revisión propia, sin revisor independiente.
1. Ambiguities:
   - Alto, resuelto: RF-2 copiaba solo la carpeta del plugin, y en un monorepo la construcción necesita el repositorio.
   - Medio, resuelto: nombres de la gestión, nombres reservados y códigos de error sin definir.
   - Medio, abierto: tiempo y salida máximos sin valor (RF-15; RF-15.E1 depende de la respuesta).
   - Medio, abierto: qué hace `update` con un plugin instalado desde carpeta o enlazado.
   - Medio, abierto: formato admitido del nombre de un plugin.
2. Conflicting requirements: ninguno.
3. Missing test scenarios: actualizar durante una ejecución, resuelto (RF-9.E2). Dos instalaciones a la vez: medio, abierto.
4. Conflicts with the constitution: ninguno.

## Clarification — 016-plugins-externos, round 2 (2027-01-02) · Verdict: pendiente de revisión independiente
Los hallazgos abiertos de la ronda 1 quedan resueltos con las respuestas 5 a 7 de la spec (RF-1, RF-9, RF-15, RF-18).

## Revisión independiente (sdd-reviewer, 2027-01-02) · Verdict: not ready
1 alto y 11 medios: nombres protegidos; manifiesto enlazado que cambia; construcción en monorepo; límite e interrupción al instalar; elección de etiqueta; transiciones de `update`; exclusión sin activar/desactivar; códigos y registro ilegible; protocolo y compatibilidad; entrada e invocación; límite de salida; Ctrl+C.
Corregidos en la spec (el límite de instalación, decidido por el dueño: 10 minutos). Pendiente de comprobar el cierre.

## Clarification — 016-plugins-externos, round 3 (2027-01-02) · Verdict: ready for plan
El revisor cerró los 12 hallazgos y señaló 1 medio nuevo: código de salida al interrumpir. Corregido (128 más la señal, igual que `run`); comprobado por el autor, sin nueva pasada del revisor.
