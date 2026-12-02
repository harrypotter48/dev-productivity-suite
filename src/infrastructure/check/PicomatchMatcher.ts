// 001: RF-7.H1 (an empty exclude never matches), RF-6.H1, RF-6.S1, RF-13.S1.
import picomatch from "picomatch";

import type {
  PathMatcher,
  PathPredicate,
} from "../../domain/ports/PathMatcher.js";

// Globs do not match line breaks: a name such as "a\nb.ts" would silently escape `include`
// (RF-6.S1). Control characters are neutralised before matching; patterns cannot contain them.
// eslint-disable-next-line no-control-regex -- control characters are the target of this pattern
const CONTROL = /[\u0000-\u001f\u007f]/g;

export class PicomatchMatcher implements PathMatcher {
  compile(patterns: readonly string[]): PathPredicate {
    if (patterns.length === 0) return () => false;
    const isMatch = picomatch([...patterns], { dot: true });
    return path => isMatch(path.replace(CONTROL, "\uFFFD"));
  }
}
