import { AbstractExpression } from './AbstractExpression';
import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Implements PEG negative lookahead (`!`). Succeeds when the operand
 * fails at the current position and consumes no input.
 */
export class NotPredicateExpression extends AbstractExpression {
  private readonly stateful: boolean;

  /**
   * Stores the operand and records whether matching it uses capture bindings.
   */
  constructor(private readonly operand: ExpressionInterface) {
    super();
    this.stateful = operand.isStateful();
  }

  /**
   * Returns the expression evaluated by the lookahead.
   */
  expression(): ExpressionInterface {
    return this.operand;
  }

  /**
   * Tests the operand with failure reporting suppressed. The parse context
   * restores the previous capture bindings after the test. An operand match
   * causes the predicate to fail and record its own expectation. An operand
   * failure yields an empty match at the original offset.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    if (context.matchExpressionSilently(this.operand, offset) !== null) {
      context.recordFailure(offset, this.describe());
      return null;
    }
    return context.emptyMatch(offset);
  }

  /**
   * Prefixes the operand's label with `!` for diagnostics and traces.
   */
  override describe(): string {
    return `!${this.operand.describe()}`;
  }

  /**
   * Reports the operand's use of capture bindings to the parser.
   */
  override isStateful(): boolean {
    return this.stateful;
  }
}
