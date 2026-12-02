export type PathPredicate = (path: string) => boolean;

export interface PathMatcher {
  /** Compiles glob patterns into a predicate; an empty list never matches. */
  compile(patterns: readonly string[]): PathPredicate;
}
