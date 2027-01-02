// 016-plugins-externos: findings of the independent review.
import fs from "node:fs";
import path from "node:path";

import { jest } from "@jest/globals";

import { createSandbox, type Sandbox } from "../test-support/016-plugin-harness";

jest.setTimeout(30_000);

describe("016-plugins-externos review findings", () => {
  let box: Sandbox;

  beforeAll(() => {
    box = createSandbox();
  });
  afterAll(() => box.dispose());
  beforeEach(() => {
    fs.rmSync(box.data, { recursive: true, force: true });
    for (const name of fs.readdirSync(box.base))
      if (name !== "home" && name !== "work") fs.rmSync(path.join(box.base, name), { recursive: true, force: true });
  });

  /** A repository that tracks `shared/x.txt`, whose folder is then replaced by a link that leaves it. */
  const repositoryWithLinkedParent = (ignored: boolean) => {
    const repository = path.join(box.base, "mono");
    const source = box.plugin("mono/plugins/demo", { build: [["node", "-e", ""]] });
    fs.mkdirSync(path.join(repository, "shared"));
    fs.writeFileSync(path.join(repository, "shared", "x.txt"), "tracked");
    box.git(repository, "init", "-q");
    box.git(repository, "add", "-A");
    fs.rmSync(path.join(repository, "shared"), { recursive: true });
    const outside = path.join(box.base, "outside");
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, "x.txt"), "do-not-copy");
    fs.symlinkSync(outside, path.join(repository, "shared"));
    if (ignored) fs.writeFileSync(path.join(repository, ".gitignore"), "shared\n");
    return { source, outside };
  };

  it.each([true, false])(
    "RF-2.S1: a folder on the way that is a link leaving the repository is rejected (ignored: %s)",
    async ignored => {
      const { source, outside } = repositoryWithLinkedParent(ignored);
      const result = await box.run(["plugin", "install", source]);
      expect(result.code).toBe(2);
      expect(fs.readdirSync(path.join(box.data, "plugins"))).toEqual([]);
      expect(fs.readFileSync(path.join(outside, "x.txt"), "utf8")).toBe("do-not-copy");
    }
  );

  it("RF-8.F1: a versioned registry is found whatever the case Git keeps its name in", async () => {
    await box.run(["plugin", "install", box.plugin("source")]);
    box.git(box.home, "init", "-q");
    const blob = box.git(box.home, "hash-object", "-w", ".devbooster/registry.json");
    box.git(box.home, "update-index", "--add", "--cacheinfo", `100644,${blob},.devbooster/Registry.json`);
    const result = await box.run(["demo", "eco"]);
    fs.rmSync(path.join(box.home, ".git"), { recursive: true });
    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");
  });
});
