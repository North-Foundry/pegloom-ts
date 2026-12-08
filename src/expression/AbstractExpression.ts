import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Base class for grammar expressions. Each subclass defines its matcher
 * and its description for diagnostics and traces.
 */
export abstract class AbstractExpression implements ExpressionInterface {
  /**
   * Attempts to match at a zero-based UTF-16 input offset.
   * Returns a match result or `null` on failure.
   */
  abstract match(context: ParseContext, offset: number): MatchResult | null;

  /**
   * Returns a readable representation of the expression.
   */
  abstract describe(): string;

  /**
   * Reports false by default. Override this method when evaluating the
   * expression or its operands can depend on or affect capture bindings.
   */
  isStateful(): boolean {
    return false;
  }
}
