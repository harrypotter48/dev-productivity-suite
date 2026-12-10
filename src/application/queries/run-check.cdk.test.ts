// 009-cdk-template: RF-5.H1, RF-5.E1, RF-6.H1, RF-6.E1, RF-6.F1 — the rule through runCheck with a fake runner.
import type { CdkTemplateRule, CheckConfig } from "../../domain/entities/CheckConfig.js";
import type { RepositoryFiles } from "../../domain/ports/RepositoryFiles.js";
import type { SynthRequest, SynthResult, SynthRunner } from "../../domain/ports/SynthRunner.js";
import { PicomatchMatcher } from "../../infrastructure/check/PicomatchMatcher.js";
import { runCheck } from "./run-check.js";

const rule = (over: Partial<CdkTemplateRule> = {}): CdkTemplateRule => ({
  id: "cdk-safety",
  type: "cdk-template",
  severity: "blocker",
  exclude: [],
  timeout: 180,
  stackWarn: 400,
  stackBlock: 480,
  allow: [],
  ...over,
});

const wildcardTemplate = {
  stack: "AppStack",
  nested: false,
  template: {
    Resources: {
      Role1: {
        Type: "AWS::IAM::Role",
        Metadata: { "aws:cdk:path": "AppStack/Role/Resource" },
        Properties: { Policies: [{ PolicyName: "p", PolicyDocument: { Statement: [{ Effect: "Allow", Action: "s3:*", Resource: "arn:aws:s3:::b/*" }] } }] },
      },
    },
  },
};

function setup(result: SynthResult, files: string[] = ["cdk.json", "bin/app.ts"]) {
  const calls: SynthRequest[] = [];
  const synth: SynthRunner = {
    synth: async request => {
      calls.push(request);
      return result;
    },
  };
  const ports = {
    files: { root: async () => "/repo", list: async () => files } as RepositoryFiles,
    matcher: new PicomatchMatcher(),
    reader: { read: async () => "" },
    synth,
  };
  return { calls, ports };
}
const run = (ports: ReturnType<typeof setup>["ports"] | Record<string, unknown>, over: Partial<CdkTemplateRule> = {}) =>
  runCheck(ports as never, { schema: 1, rules: [rule(over)] } as CheckConfig, "/repo");

describe("009-cdk-template", () => {
  describe("run-check with cdk-template", () => {
    it("RF-5.H1: the default command, the output of the rule and the time limit reach the runner", async () => {
      const t = setup({ ok: true, templates: [wildcardTemplate] });
      const result = await run(t.ports);
      expect(t.calls).toEqual([{ root: "/repo", command: "npx cdk synth --quiet", timeoutMs: 180_000 }]);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0]).toMatchObject({ rule: "cdk-safety", severity: "blocker", file: "cdk:AppStack" });
    });

    it("RF-5.E1: a configured synth replaces the default command and timeout", async () => {
      const t = setup({ ok: true, templates: [] });
      await run(t.ports, { synth: "node scripts/synth.js", timeout: 30 });
      expect(t.calls).toEqual([{ root: "/repo", command: "node scripts/synth.js", timeoutMs: 30_000 }]);
    });

    it("RF-6.H1: a failing synthesis is a blocker with the cause and never a success", async () => {
      const t = setup({ ok: false, cause: "el comando terminó con código 1: boom" });
      const result = await run(t.ports);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0]).toMatchObject({ rule: "cdk-safety", severity: "blocker", file: "cdk.json" });
      expect(result.findings[0].message).toContain("boom");
      expect(result.summary.blocker).toBe(1);
    });

    it("RF-6.E1: a timeout reported by the runner is a blocker that says so", async () => {
      const t = setup({ ok: false, cause: "se agotó el tiempo de 180 s" });
      const result = await run(t.ports);
      expect(result.findings[0].severity).toBe("blocker");
      expect(result.findings[0].message).toMatch(/tiempo/);
    });

    it("RF-6.F1: a project without cdk.json is a blocker and the runner is never called", async () => {
      const t = setup({ ok: true, templates: [wildcardTemplate] }, ["bin/app.ts"]);
      const result = await run(t.ports);
      expect(t.calls).toEqual([]);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0].severity).toBe("blocker");
      expect(result.findings[0].message).toContain("cdk.json");
    });

    it("RF-6.F1: without a runner the rule cannot run and says so, it never passes", async () => {
      const { ports } = setup({ ok: true, templates: [] });
      const { synth: _unused, ...withoutRunner } = ports;
      const result = await run(withoutRunner);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0].severity).toBe("blocker");
    });
  });
});
