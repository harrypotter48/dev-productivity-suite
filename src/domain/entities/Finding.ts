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
}

export type CheckSummary = Record<Severity, number>;
