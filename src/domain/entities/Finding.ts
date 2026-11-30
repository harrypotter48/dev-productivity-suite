export type Severity = "blocker" | "warn" | "info";

export const SEVERITIES: readonly Severity[] = ["blocker", "warn", "info"];

export interface Finding {
  rule: string;
  severity: Severity;
  file: string;
  line: number;
  message: string;
  hint: string;
}

export type CheckSummary = Record<Severity, number>;
