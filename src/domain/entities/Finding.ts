export type Severity = "blocker" | "warn" | "info";

export const SEVERITIES: readonly Severity[] = ["blocker", "warn", "info"];

export interface Finding {
  rule: string;
  severity: Severity;
  file: string;
  line: number;
  message: string;
  hint: string;
  /** Present only when the rule declares a decision reference. */
  adr?: string;
  /** 005: only with --base; whether the finding comes from the change under review. */
  introduced?: boolean;
}

export type CheckSummary = Record<Severity, number>;

export type NoticeKind =
  | "downgrade"
  | "expired"
  | "ready-to-raise"
  | "ignore"
  | "ignore-unused";

export interface Notice {
  kind: NoticeKind;
  rule: string;
  message: string;
  reason?: string;
  until?: string;
  count?: number;
  from?: Severity;
  to?: Severity | "off";
  /** 006: the layer an inherited rule comes from (only for rules that do not come from the config at hand). */
  layer?: string;
}
