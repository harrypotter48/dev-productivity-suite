// 009-cdk-template: RF-5, RF-6, RF-7 — the port that synthesizes the CDK app of a project and returns its templates.
export interface CfnResource {
  Type: string;
  Properties?: Record<string, unknown>;
  Metadata?: Record<string, unknown>;
}

export interface StackTemplate {
  /** Name of the template file without `.template.json` and without `.nested`. */
  stack: string;
  nested: boolean;
  template: { Resources?: Record<string, CfnResource> };
}

export interface SynthRequest {
  /** Directory of the CDK app (where `cdk.json` lives). */
  root: string;
  command: string;
  timeoutMs: number;
}

export type SynthResult =
  | { ok: true; templates: StackTemplate[] }
  | { ok: false; cause: string };

export interface SynthRunner {
  synth(request: SynthRequest): Promise<SynthResult>;
}
