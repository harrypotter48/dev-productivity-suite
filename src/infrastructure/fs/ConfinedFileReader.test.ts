import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConfinedFileReader } from "./ConfinedFileReader.js";

let root: string;
let outside: string;
const reader = new ConfinedFileReader();

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-read-")));
  outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-out-")));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
});

describe("002-check-structure-rules", () => {
  describe("002 ConfinedFileReader", () => {
    it("RF-13.S1 (size): a file over the size limit is rejected, not read", async () => {
      fs.writeFileSync(path.join(root, "big.ts"), "a".repeat(3 * 1024 * 1024));
      await expect(reader.read(root, "big.ts")).rejects.toThrow(/tamaño/);
    });

    it("RF-9.S1 (symlink): a symlink resolving outside the repository is rejected", async () => {
      fs.writeFileSync(path.join(outside, "secret.ts"), "export const s = 1;");
      fs.symlinkSync(path.join(outside, "secret.ts"), path.join(root, "link.ts"));
      await expect(reader.read(root, "link.ts")).rejects.toThrow(/fuera del repositorio/);
    });

    it("D5: a regular file inside the repository is read", async () => {
      fs.writeFileSync(path.join(root, "a.ts"), "export {};");
      await expect(reader.read(root, "a.ts")).resolves.toBe("export {};");
    });

    it("RF-13.F1 (missing): a file that cannot be read rejects with a reason", async () => {
      await expect(reader.read(root, "missing.ts")).rejects.toThrow();
    });
  });
});
