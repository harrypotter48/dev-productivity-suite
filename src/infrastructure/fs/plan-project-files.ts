// 013: RF-4, RF-5, RF-9, RF-25 — every file of the new project, composed in memory before touching the disk.
import path from "node:path";

import fs from "fs-extra";
import yaml from "yaml";

import type { ProjectConfig } from "../../domain/entities/Project.js";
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

const TASKS = ["test", "build", "lint", "typecheck"];

export async function planProjectFiles(
  template: Template,
  config: ProjectConfig,
  projectName: string,
  addons: readonly ProjectAddon[],
  version?: string
): Promise<Map<string, string>> {
  const render = (content: string) =>
    content.split("{{projectName}}").join(projectName);
  const files = new Map<string, string>();
  // Case-insensitive: two names that differ only in case are one file on macOS.
  const taken = new Set<string>(["package.json"]);
  const add = (relative: string, content: string, owner: string) => {
    const key = relative.toLowerCase();
    // INV-2: two sources of one file would drop an option silently, so it fails.
    const clash = [...taken].some(
      other =>
        other === key ||
        other.startsWith(`${key}/`) ||
        key.startsWith(`${other}/`)
    );
    if (clash) throw new Error(`${owner} conflicts at '${relative}'`);
    taken.add(key);
    files.set(relative, render(content));
  };

  for (const relative of await listFiles(template.filesPath)) {
    // RF-4.H1: package.json is merged below; `.gitignore` gets its dot back.
    if (relative === "package.json") continue;
    // npm does not pack `.gitignore` files, so the template stores it without the dot.
    add(
      relative === "_gitignore" ? ".gitignore" : relative,
      await fs.readFile(path.join(template.filesPath, relative), "utf8"),
      "Template"
    );
  }

  const pkg: PackageManifest = await fs.readJson(
    path.join(template.filesPath, "package.json")
  );
  pkg.name = projectName;
  for (const addon of addons) {
    mergeEntries((pkg.scripts ??= {}), addon.scripts, addon.name);
    mergeEntries(
      (pkg.devDependencies ??= {}),
      addon.devDependencies,
      addon.name
    );
    for (const [relative, content] of addon.files)
      add(relative, content, `Addon '${addon.name}'`);
  }
  files.set("package.json", JSON.stringify(pkg, null, 2) + "\n");
  // Its own lockfile makes the project independent from a Yarn project above it.
  add("yarn.lock", "", "DevBooster");

  const run = Object.fromEntries(
    TASKS.filter(task => pkg.scripts?.[task]).map(task => [
      task,
      ["yarn", task],
    ])
  );
  // RF-25.H1: the preset of the template. RF-24.E1: without checks, tasks only.
  const checks = config.sections.checks?.enabled
    ? { extends: `devbooster:${template.name}` }
    : {};
  add(
    ".devbooster/config.yaml",
    // 014: RF-10.H1, RF-10.E1: the project is run by the version that created it, checks or not.
    yaml.stringify({
      schema: 1,
      ...(version === undefined ? {} : { version }),
      ...checks,
      run,
    }),
    "DevBooster"
  );
  return files;
}

async function listFiles(root: string, dir = ""): Promise<string[]> {
  const result: string[] = [];
  const entries = await fs.readdir(path.join(root, dir), {
    withFileTypes: true,
  });
  // RF-4.H1: template files are copied from every folder.
  for (const entry of entries) {
    const relative = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) result.push(...(await listFiles(root, relative)));
    else result.push(relative);
  }
  return result.sort();
}

function mergeEntries(
  target: PackageEntries,
  entries: PackageEntries,
  addon: string
): void {
  // INV-2: an addon never overwrites another entry silently.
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
