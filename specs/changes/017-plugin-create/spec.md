# Spec 017 — Crear plugins: `devbooster plugin create`
> Status: draft (solo decisiones anotadas; sin entrevista ni aprobación) · Owner repo: dev-productivity-suite · Affected repos: dev-productivity-suite
> Origin: none — el dueño pide generar plugins propios; queda fuera de la spec 016

## Context and goal
Hoy un plugin se escribe a mano. El objetivo es generar uno nuevo y comprobar que cumple el contrato de la spec 016.

## Decisions
- (2027-01-02, dueño) El comando es `devbooster plugin create <nombre>`, sin flag de destino. Sustituye al `devbooster create plugin` del pedido original y de la sección fuera de alcance de la spec 016.
- (2027-01-02, dueño) El destino es obligatorio: se indica siempre con `--path`.

## Scope
- El comando de creación.
- Las pruebas de conformidad de un plugin.

## Open questions
- [NEEDS CLARIFICATION] Todo el comportamiento: pendiente de la entrevista de la spec.
