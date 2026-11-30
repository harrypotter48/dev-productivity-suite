// 001: RF-7.H1 (an empty exclude never matches), RF-6.H1.
import picomatch from "picomatch";
import type { PathMatcher, PathPredicate } from "../../domain/ports/PathMatcher.js";

export class PicomatchMatcher implements PathMatcher {
  compile(patterns: readonly string[]): PathPredicate {
    if (patterns.length === 0) return () => false;
    return picomatch([...patterns], { dot: true });
  }
}
