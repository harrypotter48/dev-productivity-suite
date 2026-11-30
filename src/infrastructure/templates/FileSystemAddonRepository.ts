import path from "node:path";
import { fileURLToPath } from "node:url";

import fs from "fs-extra";

import type {
  PackageEntries,
  ProjectAddon,
} from "../../domain/entities/ProjectAddon.js";
import type {
  AddonName,
  AddonRepository,
} from "../../domain/ports/AddonRepository.js";

interface AddonContribution {
  files?: string[];
  scripts?: PackageEntries;
  devDependencies?: PackageEntries;
}

interface AddonManifest extends AddonContribution {
  templates: string[];
  variants?: Record<string, AddonContribution>;
}

export class FileSystemAddonRepository implements AddonRepository {
  constructor(
    private readonly root = fileURLToPath(
      new URL("../../../addons/", import.meta.url)
    )
  ) {}

  async load(name: AddonName, template: string): Promise<ProjectAddon> {
    const directory = path.join(this.root, name);
    const manifest: AddonManifest = await fs.readJson(
      path.join(directory, "addon.json")
    );
    if (!manifest.templates.includes(template)) {
      throw new Error(`Addon '${name}' is not compatible with '${template}'`);
    }

    const variant = manifest.variants?.[template];
    const files = new Map<string, string>();
    await this.collectFiles(directory, manifest.files ?? [], files);
    if (variant) {
      await this.collectFiles(
        path.join(directory, "variants", template),
        variant.files ?? [],
        files
      );
    }
    return {
      name,
      files,
      scripts: { ...manifest.scripts, ...variant?.scripts },
      devDependencies: {
        ...manifest.devDependencies,
        ...variant?.devDependencies,
      },
    };
  }

  private async collectFiles(
    directory: string,
    names: string[],
    files: Map<string, string>
  ): Promise<void> {
    for (const name of names) {
      if (
        name
          .split("/")
          .some(
            part =>
              !part || part === "." || part === ".." || part.includes("\\")
          )
      ) {
        throw new Error(`Invalid addon path: ${name}`);
      }
      files.set(
        name,
        await fs.readFile(path.join(directory, "files", name), "utf8")
      );
    }
  }
}
