import path from "node:path";

import fs from "fs-extra";

import type {
  PackageEntries,
  ProjectAddon,
} from "../../domain/entities/ProjectAddon.js";
import type { Template } from "../../domain/entities/Template.js";

interface PackageManifest {
  name: string;
  scripts?: PackageEntries;
  devDependencies?: PackageEntries;
}

export async function planProjectFiles(
  template: Template,
  projectName: string,
  addons: readonly ProjectAddon[]
) {
  const packagePath = path.join(template.filesPath, "package.json");
  const pkg: PackageManifest = await fs.readJson(packagePath);
  pkg.name = projectName;
  const files = new Map<string, string>();
  const seen = new Set(["package.json"]);

  for (const addon of addons) {
    mergeEntries((pkg.scripts ??= {}), addon.scripts, addon.name);
    mergeEntries(
      (pkg.devDependencies ??= {}),
      addon.devDependencies,
      addon.name
    );
    for (const [relative, content] of addon.files) {
      const key = relative.toLowerCase();
      const conflicts = [...seen].some(
        previous =>
          previous === key ||
          previous.startsWith(key + "/") ||
          key.startsWith(previous + "/")
      );
      if (conflicts || (await overlapsTemplate(template.filesPath, relative))) {
        throw new Error(`Addon '${addon.name}' conflicts at '${relative}'`);
      }
      seen.add(key);
      files.set(relative, content);
    }
  }
  files.set("package.json", JSON.stringify(pkg, null, 2) + "\n");
  return files;
}

function mergeEntries(
  target: PackageEntries,
  entries: PackageEntries,
  addon: string
): void {
  for (const [key, value] of Object.entries(entries)) {
    if (
      Object.prototype.hasOwnProperty.call(target, key) &&
      target[key] !== value
    ) {
      throw new Error(
        `Addon '${addon}' conflicts on package.json entry '${key}'`
      );
    }
    target[key] = value;
  }
}

async function overlapsTemplate(
  root: string,
  relative: string
): Promise<boolean> {
  const segments = relative.split("/");
  let current = root;
  for (const [index, segment] of segments.entries()) {
    const entries = await fs.readdir(current, { withFileTypes: true });
    const match = entries.find(
      entry => entry.name.toLowerCase() === segment.toLowerCase()
    );
    if (!match) return false;
    if (index === segments.length - 1 || !match.isDirectory()) return true;
    current = path.join(current, match.name);
  }
  return false;
}
