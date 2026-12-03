// 008-check-debt B4 — `check --base` bloquea cuando borrar un archivo deja una carpeta sin lo que exige la regla (RF-11.H1).
import type { CheckConfig } from "../../../../domain/entities/CheckConfig.js";
import type { FileChange, RepositoryChanges } from "../../../../domain/ports/RepositoryChanges.js";
import { PicomatchMatcher } from "../../../check/PicomatchMatcher.js";
import { executeCheck, type CheckCommandPorts } from "./check.js";

const config: CheckConfig = {
  schema: 1,
  rules: [{ id: "shape", type: "folder-structure", severity: "blocker", exclude: [], folders: ["src/features/*"], require: ["index.ts"] }],
};
const run = (entries: Record<string, FileChange>) => {
  const ports: CheckCommandPorts = {
    files: { root: async () => "/repo", list: async () => ["src/features/a/x.ts"] },
    matcher: new PicomatchMatcher(),
    loadConfig: async () => ({ config }),
    changes: { changedSince: async () => new Map(Object.entries(entries)) } as RepositoryChanges,
  };
  const out: string[] = [];
  return executeCheck({ base: "main", format: "json" }, "/repo", ports, { stdout: t => void out.push(t), stderr: () => undefined }).then(code => ({ code, doc: JSON.parse(out.join("")) }));
};

describe("008-check-debt", () => {
  describe("check --base with a deleted file", () => {
    it("RF-11.H1: the missing index.ts is introduced and the exit is 1", async () => {
      const r = await run({ "src/features/a/index.ts": { all: false, added: [], deleted: true } as FileChange });
      expect(r.code).toBe(1);
      expect(r.doc.findings[0].introduced).toBe(true);
    });

    it("RF-11.E1: the same finding without any change is pre-existing and does not block", async () => {
      const r = await run({});
      expect(r.code).toBe(0);
      expect(r.doc.findings[0].introduced).toBe(false);
    });
  });
});
