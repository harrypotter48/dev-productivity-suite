// 002: RF-8.H1 (AST analysis). Loaded lazily so `check` stays fast when no rule reads code (plan D3).
type TypeScript = typeof import("typescript");

let loaded: Promise<TypeScript> | undefined;

export function loadTypeScript(): Promise<TypeScript> {
  loaded ??= import("typescript").then(module => ((module as unknown as { default?: TypeScript }).default ?? module) as TypeScript);
  return loaded;
}
