/** The package an import specifier names: `@acme/db/client` belongs to `@acme/db`. */
export function packageName(specifier: string): string {
  const parts = specifier.split("/");
  // RF-9.E1: a scoped name keeps its scope.
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}
