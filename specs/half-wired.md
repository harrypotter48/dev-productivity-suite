# Half-wired features

Seems finished, no real effect: UI without backend, unenforced permissions, unsent emails,
unreachable flows with leftover code. Not `@legacy` (confirmed unused code).

Stable `HW-NN`, cited by code/specs: never reuse or renumber; a closed entry is never deleted,
it moves to "Resolved" with its resolution date and same ID.

## Active

### HW-01 · <Feature> (`<module>`)
- Where: <file(s)>
- What it seems to do: <suggested by user/UI/code>
- What is actually missing: <absent/disconnected piece>
- Decision: <who/when/why, or "undecided">

### HW-NN · Accepted finding · <screen, endpoint or rule> (`<module>`)
- Where: <file(s) or screen>
- Finding: <defect/improvement, severity, evidence>
- Accepted by: <who/when/why not corrected here>

### HW-03 · Accepted finding · versión fijada y `page-imports` (`check`, `run`, `create`)
- Where: `src/infrastructure/version/`, `src/infrastructure/presets/builtin.ts`, `src/main.ts`, `create-project.ts`
- Finding: bajos de las revisiones de 014. Si Git falla y `HOME` es el proyecto, un release dentro de él puede contar como externo; `run` y el lector del pin no parsean el YAML igual (deducido, sin ejecutar); el mensaje de instalación puede proponer una versión anterior y reapunta el lanzador global; dos releases con la misma versión; con Git caído, un proyecto anidado fija versión; `page-imports` acepta cualquier archivo bajo `pages/`; la llamada en `main.ts` no tiene test automático.
- Accepted by: dueño, 2026-12-25, al aceptar 014.

### HW-04 · Accepted finding · límites de `verify` (`verify`, `supports`)
- Where: `lib/commands/verify/`, `src/infrastructure/version/run-pinned-version.ts`
- Finding: bajos de las revisiones de 015, listados en «Límites conocidos» de `specs/capabilities/verify/spec.md`; además, `rigorkit script verify` puede sugerir instalar una versión anterior a 2.1.0, que rigorkit rechaza.
- Accepted by: dueño, 2026-12-30, al aceptar 015.

### HW-05 · Accepted finding · límites de los plugins (`plugins`)
- Where: `src/infrastructure/plugins/`
- Finding: bajos de las revisiones de 016, listados en «Límites conocidos» de `specs/capabilities/plugins/spec.md`.
- Accepted by: dueño, 2027-01-02, al archivar 016.

## Resolved

### HW-NN · <Feature> — resolved on <YYYY-MM-DD>
- <What was done, change (<id>)>
