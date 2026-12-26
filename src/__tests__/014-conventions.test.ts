// 014-convenciones-frontend: the layout rules of next and react, on the real templates and presets.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { createProject, readProjectConfig, type ProjectCreationPorts } from "../application/mutations/create-project";
import { runChecks } from "../application/queries/run-check";
import { createVirtualPorts } from "../infrastructure/check/virtualPorts";
import { ConfigResolver } from "../infrastructure/config/ConfigResolver";
import { ConfinedFileReader } from "../infrastructure/fs/ConfinedFileReader";
import { FileSystemProjectGenerator } from "../infrastructure/fs/FileSystemProjectGenerator";
import { GitProjectInitializer } from "../infrastructure/git/GitProjectInitializer";
import { GitRepositoryFiles } from "../infrastructure/git/GitRepositoryFiles";
import { FileSystemAddonRepository } from "../infrastructure/templates/FileSystemAddonRepository";
import { FileSystemTemplateRepository } from "../infrastructure/templates/FileSystemTemplateRepository";

const FRONTENDS = ["next", "react"];
const OFF = { enabled: false };
const P = "src/presentation";

const repo = path.resolve(process.cwd());
const ports: ProjectCreationPorts = {
  templates: new FileSystemTemplateRepository(path.join(repo, "templates")),
  addons: new FileSystemAddonRepository(path.join(repo, "addons")),
  generator: new FileSystemProjectGenerator(),
  git: new GitProjectInitializer(),
  schemaErrors: async () => [],
};

const readTree = (root: string, dir = ""): Record<string, string> => {
  const result: Record<string, string> = {};
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const relative = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) Object.assign(result, readTree(root, relative));
    else result[relative] = fs.readFileSync(path.join(root, relative), "utf8");
  }
  return result;
};

async function check(files: Record<string, string>) {
  const virtual = createVirtualPorts(files);
  const resolved = await new ConfigResolver({
    files: virtual.files,
    reader: virtual.reader!,
    toolVersion: "2.0.0",
  }).resolve("/repo", "/repo");
  expect(resolved.errors).toBeUndefined();
  return (await runChecks(virtual, resolved.scopes ?? [], "/repo", { today: "2026-12-25" })).findings;
}

describe("014-convenciones-frontend conventions", () => {
  let base: string;
  const projects: Record<string, Record<string, string>> = {};

  const create = async (template: string, sections: Record<string, unknown> = {}, name = "demo") => {
    const target = path.join(base, template, name);
    const config = await readProjectConfig(ports, { template, sections: { git: { init: false }, ...sections } });
    await createProject(ports, config, target);
    const files = readTree(target);
    // The version pin is covered by its own tests; here any tool version must be able to check.
    files[".devbooster/config.yaml"] = files[".devbooster/config.yaml"].replace(/^version: .*\n/m, "");
    return files;
  };

  beforeAll(async () => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-014-c-"));
    for (const template of FRONTENDS) projects[template] = await create(template);
  });
  afterAll(() => fs.rmSync(base, { recursive: true, force: true }));

  /** The new project plus some files; each file is a harmless module unless its code is given. */
  const add = (template: string, extra: string[] | Record<string, string>) => ({
    ...projects[template],
    ...(Array.isArray(extra) ? Object.fromEntries(extra.map(file => [file, "export {};\n"])) : extra),
  });
  const clean = async (extra: string[] | Record<string, string>, templates = FRONTENDS) => {
    for (const template of templates) expect(await check(add(template, extra))).toEqual([]);
  };
  const blocks = async (rule: string, file: string, at = file, templates = FRONTENDS) => {
    for (const template of templates) {
      const findings = await check(add(template, [file]));
      expect(findings).toContainEqual(expect.objectContaining({ rule, file: at, severity: "blocker" }));
    }
  };

  it("RF-1.H1: the interface lives under src/presentation", () => {
    for (const template of FRONTENDS) {
      const names = Object.keys(projects[template]);
      expect(names).toContain(`${P}/pages/HomePage/index.tsx`);
      expect(names).toContain(`${P}/components/Welcome/index.tsx`);
      expect(names.filter(n => n.startsWith("src/components/"))).toEqual([]);
    }
  });

  it("RF-1.E1: without Jest the layout is the same, with no tests", async () => {
    for (const template of FRONTENDS) {
      const files = Object.keys(await create(template, { testing: OFF }, "no-jest"));
      expect(files).toContain(`${P}/pages/HomePage/index.tsx`);
      expect(files).toContain(`${P}/components/Welcome/index.tsx`);
      expect(files.filter(f => /\.test\./.test(f))).toEqual([]);
    }
  });

  it("RF-2.H1: a new project with everything on has no finding", async () => {
    await clean({});
  });

  it("RF-2.E1: a new project with the four tools off has no finding", async () => {
    for (const template of FRONTENDS) {
      const files = await create(template, { linting: OFF, testing: OFF, typecheck: OFF }, "no-tools");
      expect(await check(files)).toEqual([]);
    }
  });

  it("RF-2.F1: what installing and building leave behind adds no finding", async () => {
    for (const template of FRONTENDS) {
      const dir = path.join(base, template, "built");
      const config = await readProjectConfig(ports, { template, sections: { git: { init: false } } });
      await createProject(ports, config, dir);
      execFileSync("git", ["init"], { cwd: dir, stdio: "pipe" });
      const output = template === "next" ? ".next/server/Bad.js" : "dist/assets/Bad.js";
      for (const file of [output, "node_modules/x/src/components/Bad.tsx"]) {
        fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        fs.writeFileSync(path.join(dir, file), "process.env.ANY;\n");
      }
      const virtual = createVirtualPorts({});
      const real = { ...virtual, files: new GitRepositoryFiles(), reader: new ConfinedFileReader() };
      const config2 = path.join(dir, ".devbooster/config.yaml");
      fs.writeFileSync(config2, fs.readFileSync(config2, "utf8").replace(/^version: .*\n/m, ""));
      const root = await real.files.root(dir);
      const resolved = await new ConfigResolver({ files: real.files, reader: real.reader, toolVersion: "2.0.0" }).resolve(root, dir);
      expect((await runChecks(real, resolved.scopes ?? [], root, { today: "2026-12-25" })).findings).toEqual([]);
    }
  });

  it("RF-3.H1: a component in src/components is blocked and the rule is named", async () => {
    await blocks("legacy-folders", "src/components/Card.tsx");
  });

  it("RF-3.E1: src/config, src/lib and src/domain are free", async () => {
    await clean(["src/config/other.ts", "src/lib/a.ts", "src/domain/a.ts"]);
  });

  it("RF-3.F1: src/hooks, src/pages and src/stores are blocked too", async () => {
    await blocks("legacy-folders", "src/hooks/a.ts");
    await blocks("legacy-folders", "src/pages/a.tsx");
    await blocks("legacy-folders", "src/stores/a.ts");
  });

  it("RF-4.H1: a <X>Page folder with its index is right", async () => {
    await clean([`${P}/pages/LoginPage/index.tsx`]);
  });

  it("RF-4.E1: a page can have its own components", async () => {
    await clean([`${P}/pages/LoginPage/index.tsx`, `${P}/pages/LoginPage/components/Form/index.tsx`]);
  });

  it("RF-4.F1: a folder without the suffix, a loose file and a page without index are blocked", async () => {
    await blocks("page-names", `${P}/pages/Login/index.tsx`);
    await blocks("page-names", `${P}/pages/loginPage/index.tsx`);
    await blocks("page-names", `${P}/pages/Login.tsx`);
    await blocks("page-folders", `${P}/pages/LoginPage/other.ts`, `${P}/pages/LoginPage`);
  });

  it("RF-5.H1: a component is a folder with index", async () => {
    await clean([`${P}/components/Card/index.tsx`]);
  });

  it("RF-5.E1: components can be nested", async () => {
    await clean([`${P}/components/Card/index.tsx`, `${P}/components/Card/components/Title/index.tsx`]);
  });

  it("RF-5.F1: a loose component, a name out of PascalCase and a folder without index are blocked", async () => {
    await blocks("component-files", `${P}/components/Card.tsx`);
    await blocks("component-files", `${P}/pages/HomePage/components/Card.tsx`);
    await blocks("component-names", `${P}/components/card/index.tsx`);
    await blocks("component-names", `${P}/components/Card-title/index.tsx`);
    await blocks("component-names", `${P}/components/Card_title/index.tsx`);
    await blocks("component-names", `${P}/components/Welcome/components/title/index.tsx`);
    await blocks("component-folders", `${P}/components/Card/styles.ts`, `${P}/components/Card`);
  });

  const SUFFIXED = [
    ["hooks", "hook", "hook-names"],
    ["types", "type", "type-names"],
    ["constants", "constant", "constant-names"],
    ["helpers", "helper", "helper-names"],
    ["stores", "store", "store-names"],
  ];

  it("RF-6.H1: each folder with its suffix is right", async () => {
    await clean(SUFFIXED.map(([folder, suffix]) => `${P}/shared/${folder}/cart.${suffix}.ts`));
    await clean([`${P}/shared/hooks/useCard.hook.ts`, `${P}/pages/HomePage/stores/cart.store.ts`]);
  });

  it("RF-6.E1: index.ts and the test beside the file are admitted", async () => {
    await clean(SUFFIXED.flatMap(([folder, suffix]) => [
      `${P}/shared/${folder}/index.ts`,
      `${P}/shared/${folder}/cart.${suffix}.test.ts`,
    ]));
  });

  it("RF-6.F1: a file without the suffix of its folder is blocked", async () => {
    for (const [folder, , rule] of SUFFIXED) await blocks(rule, `${P}/shared/${folder}/card.ts`);
    await blocks("type-names", `${P}/components/Welcome/types/card.ts`);
  });

  it("RF-7.H1: a hook file that ends in .hook is right", async () => {
    await clean([`${P}/components/Welcome/useCard.hook.tsx`]);
  });

  it("RF-7.E1: a name that starts with use but is not a hook is right", async () => {
    await clean([`${P}/shared/types/user.type.ts`, `${P}/components/Welcome/useCard.hook.test.ts`]);
  });

  it("RF-7.F1: a hook without .hook is blocked anywhere in presentation", async () => {
    await blocks("use-names", `${P}/components/Welcome/useCard.ts`);
  });

  it("RF-8.H1: entities belong to the domain", async () => {
    await clean(["src/domain/entities/user.ts"]);
  });

  it("RF-8.E1: entities inside shared are blocked", async () => {
    await blocks("no-entities", `${P}/shared/entities/user.ts`);
  });

  it("RF-8.F1: entities under presentation are blocked", async () => {
    await blocks("no-entities", `${P}/entities/user.ts`);
  });

  const LOGIN = `${P}/pages/LoginPage/index.tsx`;
  const login = (specifier: string) =>
    `import LoginPage from "${specifier}";\n\nexport default function Page() {\n  return <LoginPage />;\n}\n`;
  const ALIAS = JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } });
  const page = (code: string) => ({
    [LOGIN]: "export default function LoginPage() {\n  return null;\n}\n",
    "app/login/page.tsx": code,
    "tsconfig.json": ALIAS,
  });

  it("RF-9.H1: a route that renders its page is right", async () => {
    await clean(page(login("../../src/presentation/pages/LoginPage")), ["next"]);
  });

  it("RF-9.E1: the alias and the relative path are both admitted", async () => {
    await clean(page(login("@/presentation/pages/LoginPage")), ["next"]);
    await clean(page(login("../../src/presentation/pages/LoginPage/index")), ["next"]);
  });

  it("RF-9.F1: a route that imports anything else of presentation, or no page, is blocked", async () => {
    for (const target of ["components/Welcome", "shared/helpers/a.helper", "pages/LoginPage/hooks/useA.hook", "pages/LoginPage/stores/a.store"]) {
      for (const specifier of [`../../src/presentation/${target}`, `@/presentation/${target}`]) {
        const files = add("next", {
          ...page(`import "${specifier}";\n${login("../../src/presentation/pages/LoginPage")}`),
          [`${P}/${target}${target.startsWith("components") ? "/index.tsx" : ".ts"}`]: "export {};\n",
        });
        expect(await check(files)).toContainEqual(
          expect.objectContaining({ rule: "page-composes", file: "app/login/page.tsx", severity: "blocker" })
        );
      }
    }
    const empty = await check(add("next", page("export default function Page() {\n  return null;\n}\n")));
    expect(empty).toContainEqual(expect.objectContaining({ rule: "page-imports", file: "app/login/page.tsx" }));
  });

  it("INV-5: a project can switch a rule off with its reason", async () => {
    for (const template of FRONTENDS) {
      const config = `schema: 1\nextends: devbooster:${template}\nrules:\n  - id: legacy-folders\n    severity: off\n    reason: migración en curso\n`;
      expect(await check(add(template, { ".devbooster/config.yaml": config, "src/components/Card.tsx": "export {};\n" }))).toEqual([]);
    }
  });
});
