import { AbstractExpression } from './AbstractExpression';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Implements the `EOF` assertion, which checks that the parser has reached
 * the end of the input without consuming any text.
 */
export class EndOfInputExpression extends AbstractExpression {
  /**
   * Returns a zero-length match when the UTF-16 offset equals the input
   * length. At any other offset, records that `EOF` was expected.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    if (offset !== context.input().length) {
      context.recordFailure(offset, this.describe());
      return null;
    }
    return context.emptyMatch(offset);
  }

  /**
   * Returns the end-of-input label for diagnostics and traces.
   */
  override describe(): string {
    return 'EOF';
  }
}
