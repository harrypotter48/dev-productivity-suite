// 009-cdk-template: RF-7.H1, RF-8.*, RF-9.*, RF-10.H1, RF-11.*, RF-12.* — the pure analysis of synthesized templates.
import type { CdkTemplateRule } from "../../entities/CheckConfig.js";
import type { StackTemplate } from "../../ports/SynthRunner.js";
import { analyzeTemplates } from "./analyze.js";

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

type Statement = Record<string, unknown>;
const allow = (action: string | string[], resource: string | string[] = "arn:aws:s3:::bucket/*", effect = "Allow"): Statement => ({
  Effect: effect,
  Action: action,
  Resource: resource,
});
const doc = (statements: Statement | Statement[]) => ({ Version: "2012-10-17", Statement: statements });
const withPath = (path: string | undefined) => (path === undefined ? {} : { Metadata: { "aws:cdk:path": path } });

const role = (statements: Statement | Statement[], path: string | undefined = "AppStack/Role/Resource", managed?: unknown[]) => ({
  Type: "AWS::IAM::Role",
  ...withPath(path),
  Properties: {
    AssumeRolePolicyDocument: {},
    Policies: [{ PolicyName: "inline", PolicyDocument: doc(statements) }],
    ...(managed ? { ManagedPolicyArns: managed } : {}),
  },
});
const stack = (name: string, resources: Record<string, unknown>, nested = false): StackTemplate => ({
  stack: name,
  nested,
  template: { Resources: resources as never },
});
const many = (count: number, prefix = "R") =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`${prefix}${i}`, { Type: "AWS::SNS::Topic" }]));

describe("009-cdk-template", () => {
  describe("analysis of synthesized templates", () => {
    it("RF-8.H1: an action service:* in a role, a policy or a managed policy is a blocker naming stack, logical id and path", () => {
      const resources = {
        Role1: role(allow("s3:*")),
        Policy1: { Type: "AWS::IAM::Policy", Metadata: { "aws:cdk:path": "AppStack/Policy/Resource" }, Properties: { PolicyName: "p", PolicyDocument: doc(allow("dynamodb:*")) } },
        Managed1: { Type: "AWS::IAM::ManagedPolicy", Metadata: { "aws:cdk:path": "AppStack/Managed/Resource" }, Properties: { PolicyDocument: doc(allow("sqs:*")) } },
      };
      const findings = analyzeTemplates([stack("AppStack", resources)], rule());
      expect(findings).toHaveLength(3);
      expect(findings.every(f => f.severity === "blocker" && f.rule === "cdk-safety")).toBe(true);
      const role1 = findings.find(f => f.message.includes("Role1"));
      expect(role1?.file).toBe("cdk:AppStack");
      expect(role1?.message).toContain("AppStack/Role/Resource");
      expect(role1?.message).toContain("s3:*");
    });

    it("RF-8.E1: an action * is a blocker", () => {
      const findings = analyzeTemplates([stack("AppStack", { Role1: role(allow("*")) })], rule());
      expect(findings).toHaveLength(1);
      expect(findings[0].severity).toBe("blocker");
    });

    it("RF-8.E2: a concrete action on a concrete resource has no findings", () => {
      expect(analyzeTemplates([stack("AppStack", { Role1: role(allow("s3:GetObject")) })], rule())).toEqual([]);
    });

    it("RF-8.E3: an effect Deny with * has no findings", () => {
      const resources = { Role1: role(allow("*", "*", "Deny")) };
      expect(analyzeTemplates([stack("AppStack", resources)], rule())).toEqual([]);
    });

    it("RF-8.F1: a wildcard among several actions in an array is a blocker", () => {
      const resources = { Role1: role(allow(["s3:GetObject", "ec2:*", "s3:PutObject"])) };
      const findings = analyzeTemplates([stack("AppStack", resources)], rule());
      expect(findings).toHaveLength(1);
      expect(findings[0].message).toContain("ec2:*");
    });

    it("RF-9.H1: a resource * with a concrete action is a blocker", () => {
      const findings = analyzeTemplates([stack("AppStack", { Role1: role(allow("s3:GetObject", "*")) })], rule());
      expect(findings).toHaveLength(1);
      expect(findings[0].severity).toBe("blocker");
      expect(findings[0].message).toContain("Role1");
    });

    it("RF-9.E1: an allow entry for that action and resource, with a reason, exempts it", () => {
      const entry = { action: "xray:PutTraceSegments", resource: "*", reason: "X-Ray does not accept specific resources" };
      const resources = { Role1: role(allow("xray:PutTraceSegments", "*")) };
      expect(analyzeTemplates([stack("AppStack", resources)], rule({ allow: [entry] }))).toEqual([]);
    });

    it("RF-9.E2: the same entry does not exempt another action on resource *", () => {
      const entry = { action: "xray:PutTraceSegments", resource: "*", reason: "X-Ray does not accept specific resources" };
      const resources = { Role1: role(allow("s3:GetObject", "*")) };
      const findings = analyzeTemplates([stack("AppStack", resources)], rule({ allow: [entry] }));
      expect(findings).toHaveLength(1);
      expect(findings[0].severity).toBe("blocker");
    });

    it("RF-10.H1: a role with AdministratorAccess, as a string or as Fn::Join, is a blocker", () => {
      const asString = ["arn:aws:iam::aws:policy/AdministratorAccess"];
      const asJoin = [{ "Fn::Join": ["", ["arn:", { Ref: "AWS::Partition" }, ":iam::aws:policy/AdministratorAccess"]] }];
      for (const managed of [asString, asJoin]) {
        const findings = analyzeTemplates([stack("AppStack", { Admin: role(allow("s3:GetObject"), "AppStack/Admin/Resource", managed) })], rule());
        expect(findings).toHaveLength(1);
        expect(findings[0].severity).toBe("blocker");
        expect(findings[0].message).toContain("AdministratorAccess");
      }
    });

    it("RF-11.H1: a stack with 400 resources is a warn", () => {
      const findings = analyzeTemplates([stack("BigStack", many(400))], rule());
      expect(findings).toHaveLength(1);
      expect(findings[0].severity).toBe("warn");
      expect(findings[0].file).toBe("cdk:BigStack");
      expect(findings[0].message).toContain("400");
    });

    it("RF-11.E1: a stack with 399 resources has no findings", () => {
      expect(analyzeTemplates([stack("BigStack", many(399))], rule())).toEqual([]);
    });

    it("RF-11.E2: a stack with 480 resources is a blocker", () => {
      const findings = analyzeTemplates([stack("BigStack", many(480))], rule());
      expect(findings).toHaveLength(1);
      expect(findings[0].severity).toBe("blocker");
    });

    it("RF-11.E3: a stack and a nested stack with 300 resources each have no findings", () => {
      const templates = [stack("BigStack", many(300)), stack("BigStackAuth", many(300, "N"), true)];
      expect(analyzeTemplates(templates, rule())).toEqual([]);
    });

    it("RF-11.E3: the thresholds come from the rule", () => {
      const findings = analyzeTemplates([stack("BigStack", many(60))], rule({ stackWarn: 50, stackBlock: 100 }));
      expect(findings.map(f => f.severity)).toEqual(["warn"]);
    });

    it("RF-12.H1: the message carries the construct path and the line is 1", () => {
      const findings = analyzeTemplates([stack("AppStack", { Role1: role(allow("*"), "AppStack/Fn/ServiceRole/Resource") })], rule());
      expect(findings[0].line).toBe(1);
      expect(findings[0].message).toContain("AppStack/Fn/ServiceRole/Resource");
    });

    it("RF-12.E1: a resource without aws:cdk:path still names stack and logical id", () => {
      const findings = analyzeTemplates([stack("AppStack", { Role1: role(allow("*"), undefined) })], rule());
      expect(findings).toHaveLength(1);
      expect(findings[0].message).toContain("AppStack");
      expect(findings[0].message).toContain("Role1");
    });

    it("RF-12.E2: the order is stable whatever the order of the stacks", () => {
      const zeta = stack("Zeta", { RoleZ: role(allow("*")) });
      const alpha = stack("Alpha", { RoleA: role(allow("*")) });
      const first = analyzeTemplates([zeta, alpha], rule());
      const second = analyzeTemplates([alpha, zeta], rule());
      expect(first).toEqual(second);
      expect(first.map(f => f.file)).toEqual(["cdk:Alpha", "cdk:Zeta"]);
    });

    it("RF-7.H1: the analysis runs on in-memory templates with no runner and no command", () => {
      expect(() => analyzeTemplates([stack("AppStack", {})], rule())).not.toThrow();
      expect(analyzeTemplates([], rule())).toEqual([]);
    });
  });
});
