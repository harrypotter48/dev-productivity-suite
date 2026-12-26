// 014: RF-12..RF-14 — which version answers a project that pins one.
import {
  baseVersion,
  compareVersions,
  satisfiesVersion,
} from "../rules/version.js";

export type VersionChoice =
  | { kind: "invoked" }
  | { kind: "installed"; version: string }
  | { kind: "missing"; install: string };

export function chooseVersion(
  range: string,
  invoked: string,
  installed: readonly string[]
): VersionChoice {
  // RF-14.H1: the invoked version wins whenever it satisfies the range.
  if (satisfiesVersion(range, invoked)) return { kind: "invoked" };
  // RF-14.E1: else the highest installed one that does.
  const usable = installed
    .filter(version => satisfiesVersion(range, version))
    .sort(compareVersions);
  const best = usable[usable.length - 1];
  // RF-12.H1, RF-14.F1.
  return best === undefined
    ? { kind: "missing", install: baseVersion(range) }
    : { kind: "installed", version: best };
}
