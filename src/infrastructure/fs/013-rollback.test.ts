// 013-plantillas-minimas: RF-16, RF-20 — a failed or interrupted write leaves nothing behind, and only that.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { writeProjectFiles, type WriteFile } from "./write-project-files";

describe("013-plantillas-minimas rollback", () => {
  let base: string;
  const files = new Map([
    ["a.txt", "a"],
    ["src/b.txt", "b"],
    ["src/deep/c.txt", "c"],
  ]);
  const real: WriteFile = (file, content) => fs.promises.writeFile(file, content, { flag: "wx" });
  const failingAt = (name: string, before?: () => void): WriteFile => async (file, content) => {
    if (file.endsWith(name)) {
      before?.();
      throw new Error("disco lleno");
    }
    await real(file, content);
  };

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-013-rb-"));
  });
  afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

  it("RF-16.H1: the destination it created disappears", async () => {
    const target = path.join(base, "p/q");
    await expect(writeProjectFiles(target, files, { writeFile: failingAt("c.txt") })).rejects.toThrow("disco lleno");
    expect(fs.existsSync(path.join(base, "p"))).toBe(false);
  });

  it("RF-16.E1: a folder that already existed stays empty", async () => {
    const target = path.join(base, "p");
    fs.mkdirSync(target);
    await expect(writeProjectFiles(target, files, { writeFile: failingAt("c.txt") })).rejects.toThrow();
    expect(fs.readdirSync(target)).toEqual([]);
  });

  it("RF-16.S1, RF-20.S1: a file somebody else put there is not deleted", async () => {
    const target = path.join(base, "p");
    const foreign = path.join(target, "src/mine.txt");
    const writeFile = failingAt("c.txt", () => fs.writeFileSync(foreign, "mine"));
    await expect(writeProjectFiles(target, files, { writeFile })).rejects.toThrow("src");
    expect(fs.readFileSync(foreign, "utf8")).toBe("mine");
    expect(fs.existsSync(path.join(target, "a.txt"))).toBe(false);
  });

  it("RF-16.F1, RF-20.F1: what could not be removed is named", async () => {
    const target = path.join(base, "p");
    const removeFile = async () => {
      throw new Error("EPERM");
    };
    await expect(
      writeProjectFiles(target, files, { writeFile: failingAt("c.txt"), removeFile })
    ).rejects.toThrow("a.txt");
  });

  it.each([true, false])("RF-20.H1, RF-20.E1: an abort removes what was created (existing folder: %s)", async existing => {
    const target = path.join(base, "p");
    if (existing) fs.mkdirSync(target);
    const controller = new AbortController();
    const writeFile: WriteFile = async (file, content) => {
      await real(file, content);
      controller.abort();
    };
    await expect(writeProjectFiles(target, files, { writeFile, signal: controller.signal })).rejects.toThrow(/interrump/i);
    expect(fs.existsSync(target)).toBe(existing);
    if (existing) expect(fs.readdirSync(target)).toEqual([]);
  });

  it("RF-16.H1: a half written file is removed too", async () => {
    const target = path.join(base, "p");
    const writeFile: WriteFile = async (file, content) => {
      await real(file, content);
      if (file.endsWith("c.txt")) throw Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });
    };
    await expect(writeProjectFiles(target, files, { writeFile })).rejects.toThrow("ENOSPC");
    expect(fs.existsSync(target)).toBe(false);
  });

  it("RF-16.H1: a successful write can be undone later", async () => {
    const target = path.join(base, "p");
    const undo = await writeProjectFiles(target, files);
    expect(fs.existsSync(path.join(target, "src/deep/c.txt"))).toBe(true);
    expect(await undo()).toEqual([]);
    expect(fs.existsSync(target)).toBe(false);
  });
});
