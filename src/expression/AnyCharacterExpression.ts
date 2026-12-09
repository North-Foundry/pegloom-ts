import { AbstractExpression } from './AbstractExpression';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';

/**
 * Implements the PEG wildcard `.`, which consumes one Unicode code point
 * at the current input position.
 */
export class AnyCharacterExpression extends AbstractExpression {
  /**
   * Matches at the supplied UTF-16 offset and advances by one code unit,
   * or two for a surrogate pair. Records a failure if there is no code
   * point at that offset.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const point = context.input().codePointAt(offset);
    if (point === undefined) {
      context.recordFailure(offset, this.describe());
      return null;
    }
    return new MatchResult(offset, offset + (point > 0xffff ? 2 : 1));
  }

  /**
   * Returns the wildcard symbol for diagnostics and traces.
   */
  override describe(): string {
    return '.';
  }
}
