export type Resolution =
  | { kind: "path"; path: string }
  | { kind: "package"; name: string };

export interface ModuleResolver {
  /** Resolves an import specifier of `fromFile` to a repository path or to a package. */
  resolve(
    root: string,
    fromFile: string,
    specifier: string,
    files: ReadonlySet<string>
  ): Promise<Resolution>;
}
