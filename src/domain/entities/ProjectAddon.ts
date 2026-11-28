export type PackageEntries = Record<string, string>;

export interface ProjectAddon {
  name: string;
  files: ReadonlyMap<string, string>;
  scripts: PackageEntries;
  devDependencies: PackageEntries;
}
