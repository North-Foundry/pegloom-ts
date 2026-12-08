import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Defines how a grammar expression matches input, describes itself, and
 * declares its use of parser state.
 */
export interface ExpressionInterface {
  /**
   * Attempts a match at the given zero-based UTF-16 input offset.
   * Returns the matched span and any generated nodes, or `null` on failure.
   */
  match(context: ParseContext, offset: number): MatchResult | null;

  /**
   * Returns a readable representation for diagnostics and traces.
   */
  describe(): string;

  /**
   * Reports whether evaluation can depend on or affect capture bindings.
   * The parser uses this flag to scope bindings and decide when it can
   * memoize an expression's result.
   */
  isStateful(): boolean;
}
