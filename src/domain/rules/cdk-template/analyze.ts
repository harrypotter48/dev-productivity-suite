// 009-cdk-template: RF-8.H1, RF-8.E1, RF-8.E3, RF-9.H1, RF-9.E1, RF-9.E2, RF-10.H1, RF-11.H1, RF-11.E2, RF-12.H1, RF-12.E2, INV-3 — pure analysis of synthesized templates; no commands, no files.
import type { CdkTemplateRule } from "../../entities/CheckConfig.js";
import type { Finding, Severity } from "../../entities/Finding.js";
import type { CfnResource, StackTemplate } from "../../ports/SynthRunner.js";
import { buildFinding } from "../finding.js";

const asList = (value: unknown): unknown[] =>
  value === undefined || value === null
    ? []
    : Array.isArray(value)
      ? value
      : [value];
const literals = (value: unknown): string[] =>
  asList(value).filter((entry): entry is string => typeof entry === "string");
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const WILDCARD_ACTION = /^[A-Za-z0-9-]+:\*$/;
const ADMIN_POLICY = /policy\/AdministratorAccess$/;

interface Located {
  finding: Finding;
  id: string;
}

function policyStatements(resource: CfnResource): Array<Record<string, unknown>> {
  const props = resource.Properties ?? {};
  const documents: unknown[] = [];
  if (resource.Type === "AWS::IAM::Role") {
    for (const policy of asList(props.Policies)) {
      if (isObject(policy)) documents.push(policy.PolicyDocument);
    }
  } else if (
    resource.Type === "AWS::IAM::Policy" ||
    resource.Type === "AWS::IAM::ManagedPolicy"
  ) {
    documents.push(props.PolicyDocument);
  }
  return documents.flatMap(document =>
    isObject(document)
      ? asList(document.Statement).filter(isObject)
      : []
  );
}

// An ARN is a literal or a Fn::Join of literals and references; only the literal parts are known.
function arnText(value: unknown): string {
  if (typeof value === "string") return value;
  if (isObject(value) && Array.isArray(value["Fn::Join"])) {
    const [separator, parts] = value["Fn::Join"] as [unknown, unknown];
    if (Array.isArray(parts)) {
      return parts
        .map(part => (typeof part === "string" ? part : ""))
        .join(typeof separator === "string" ? separator : "");
    }
  }
  return "";
}

export function analyzeTemplates(
  templates: readonly StackTemplate[],
  rule: CdkTemplateRule
): Finding[] {
  const located: Located[] = [];
  const warnSeverity: Severity = rule.severity === "info" ? "info" : "warn";
  const exempt = (action: string, resource: string) =>
    rule.allow.some(
      entry => entry.action === action && entry.resource === resource
    );

  for (const { stack, template } of templates) {
    const file = `cdk:${stack}`;
    const resources = template.Resources ?? {};
    const add = (
      id: string,
      message: string,
      hint: string,
      severity: Severity = rule.severity
    ) => {
      const finding = buildFinding(rule, { file, line: 1, message, hint });
      finding.severity = severity;
      located.push({ finding, id });
    };

    for (const [id, resource] of Object.entries(resources)) {
      const path = resource.Metadata?.["aws:cdk:path"];
      const where = `En el stack ${stack}, el recurso ${id}${typeof path === "string" ? ` (${path})` : ""}`;

      for (const statement of policyStatements(resource)) {
        if (statement.Effect !== "Allow") continue;
        const actions = literals(statement.Action);
        const targets = literals(statement.Resource);
        for (const action of actions) {
          const wildcard = action === "*" || WILDCARD_ACTION.test(action);
          if (!wildcard) continue;
          if (targets.length > 0 && targets.every(t => exempt(action, t)))
            continue;
          add(
            id,
            `${where} concede la acción comodín ${action}`,
            "Concede solo las acciones necesarias o declara una excepción en allow con su motivo."
          );
        }
        if (targets.includes("*")) {
          const open = actions.filter(action => !exempt(action, "*"));
          if (open.length > 0) {
            add(
              id,
              `${where} concede ${open.join(", ")} sobre el recurso *`,
              "Limita el recurso a los ARN necesarios o declara una excepción en allow con su motivo."
            );
          }
        }
      }

      if (resource.Type === "AWS::IAM::Role") {
        for (const arn of asList(resource.Properties?.ManagedPolicyArns)) {
          if (ADMIN_POLICY.test(arnText(arn))) {
            add(
              id,
              `${where} tiene la política administrada AdministratorAccess`,
              "Un rol de administrador da acceso total a la cuenta; usa permisos acotados."
            );
          }
        }
      }
    }

    const count = Object.keys(resources).length;
    if (count >= rule.stackBlock) {
      add(
        "",
        `El stack ${stack} tiene ${count} recursos (límite de bloqueo ${rule.stackBlock}, aviso desde ${rule.stackWarn})`,
        "Divide el stack antes de que alcance el límite de 500 recursos de CloudFormation."
      );
    } else if (count >= rule.stackWarn) {
      add(
        "",
        `El stack ${stack} tiene ${count} recursos (aviso desde ${rule.stackWarn}, bloqueo desde ${rule.stackBlock})`,
        "Planifica dividir el stack antes de que alcance el límite de 500 recursos de CloudFormation.",
        warnSeverity
      );
    }
  }

  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return located
    .sort(
      (a, b) =>
        compare(a.finding.file, b.finding.file) ||
        compare(a.id, b.id) ||
        compare(a.finding.message, b.finding.message)
    )
    .map(entry => entry.finding);
}
