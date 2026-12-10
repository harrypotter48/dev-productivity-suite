// 009-cdk-template: RF-5.H1, RF-6.H1, RF-6.E1, RF-6.F1 — the adapter that runs the synth command for real.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ProcessSynthRunner } from "./ProcessSynthRunner.js";

let work: string;
beforeEach(() => {
  work = fs.mkdtempSync(path.join(os.tmpdir(), "devbooster-synth-"));
});
afterEach(() => fs.rmSync(work, { recursive: true, force: true }));

const script = (name: string, body: string) => {
  const file = path.join(work, name);
  fs.writeFileSync(file, body);
  return `node "${file}"`;
};
const outputArg = `const out = process.argv[process.argv.indexOf("--output") + 1];`;
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

describe("009-cdk-template", () => {
  describe("ProcessSynthRunner", () => {
    it("RF-5.H1: runs the command with --output in a temporary folder, reads every template and cleans up", async () => {
      const project = path.join(work, "project");
      fs.mkdirSync(path.join(project, "cdk.out"), { recursive: true });
      fs.writeFileSync(path.join(project, "cdk.out", "keep.json"), "{}");
      const command = script(
        "synth.js",
        `const fs = require("fs"); const path = require("path"); ${outputArg}
fs.writeFileSync(path.join(process.env.MARK, "out.txt"), out);
fs.writeFileSync(path.join(out, "AppStack.template.json"), JSON.stringify({ Resources: { A: { Type: "AWS::SNS::Topic" } } }));
fs.writeFileSync(path.join(out, "AppStackAuth1F.nested.template.json"), JSON.stringify({ Resources: {} }));
fs.writeFileSync(path.join(out, "manifest.json"), "{}");`
      );
      process.env.MARK = work;
      const result = await new ProcessSynthRunner().synth({ root: project, command, timeoutMs: 20_000 });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.templates.map(t => [t.stack, t.nested])).toEqual([
        ["AppStack", false],
        ["AppStackAuth1F", true],
      ]);
      expect(result.templates[0].template.Resources).toHaveProperty("A");
      const out = fs.readFileSync(path.join(work, "out.txt"), "utf8");
      expect(path.resolve(out).startsWith(path.resolve(os.tmpdir()))).toBe(true);
      expect(fs.existsSync(out)).toBe(false);
      expect(fs.readdirSync(path.join(project, "cdk.out"))).toEqual(["keep.json"]);
    });

    it("RF-6.H1: a command that fails is not ok and the cause has the exit code and the error output", async () => {
      const command = script("fail.js", `console.error("boom: no app"); process.exit(3);`);
      const result = await new ProcessSynthRunner().synth({ root: work, command, timeoutMs: 20_000 });
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.cause).toContain("3");
      expect(result.cause).toContain("boom: no app");
    });

    it("RF-6.H1: a command that succeeds but writes no template is not ok", async () => {
      const command = script("empty.js", `process.exit(0);`);
      const result = await new ProcessSynthRunner().synth({ root: work, command, timeoutMs: 20_000 });
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.cause).toMatch(/template/i);
    });

    it("RF-6.E1: a command that exceeds the time is killed with its children and reported", async () => {
      const pidFile = path.join(work, "pid.txt");
      const command = script(
        "slow.js",
        `require("fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setTimeout(() => {}, 60000);`
      );
      const started = Date.now();
      const result = await new ProcessSynthRunner().synth({ root: work, command, timeoutMs: 500 });
      expect(Date.now() - started).toBeLessThan(15_000);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.cause).toMatch(/tiempo/i);
      const pid = Number(fs.readFileSync(pidFile, "utf8"));
      await new Promise(resolve => setTimeout(resolve, 300));
      expect(alive(pid)).toBe(false);
    });

    it("RF-6.F1: a command that does not exist is not ok and the cause says so", async () => {
      const result = await new ProcessSynthRunner().synth({ root: work, command: "definitely-not-a-command-009", timeoutMs: 20_000 });
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.cause.length).toBeGreaterThan(0);
    });
  });
});
