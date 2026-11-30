import picomatch from "picomatch";
import type { PathMatcher, PathPredicate } from "../../domain/ports/PathMatcher.js";

export class PicomatchMatcher implements PathMatcher {
  compile(patterns: readonly string[]): PathPredicate {
    if (patterns.length === 0) return () => false;
    return picomatch([...patterns], { dot: true });
  }
}
