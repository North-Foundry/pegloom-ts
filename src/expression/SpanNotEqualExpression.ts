import { AbstractExpression } from './AbstractExpression';
import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Accepts a left match when the right operand fails or ends at a different
 * offset. Both operands start at the same input position.
 */
export class SpanNotEqualExpression extends AbstractExpression {
  /**
   * Stores the operands in evaluation order.
   */
  constructor(
    private readonly leftExpression: ExpressionInterface,
    private readonly rightExpression: ExpressionInterface,
  ) {
    super();
  }

  /**
   * Returns the operand whose match is kept when the comparison succeeds.
   */
  left(): ExpressionInterface {
    return this.leftExpression;
  }

  /**
   * Returns the operand that can reject the left match by ending at the
   * same offset.
   */
  right(): ExpressionInterface {
    return this.rightExpression;
  }

  /**
   * Evaluates the left operand, then evaluates the right at the same UTF-16
   * offset in the same capture scope. Restores the saved bindings if the
   * left operand fails or both operands cover the same span.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const snapshot = context.snapshotBindings();
    const left = context.matchExpression(this.leftExpression, offset);
    if (left === null) {
      return this.fail(context, offset, snapshot);
    }
    const right = context.matchExpression(this.rightExpression, offset);
    if (right !== null && left.endOffset() === right.endOffset()) {
      return this.fail(context, offset, snapshot);
    }
    return left;
  }

  /**
   * Joins the operand labels with `:!` for diagnostics and traces.
   */
  override describe(): string {
    return `${this.leftExpression.describe()}:!${this.rightExpression.describe()}`;
  }

  /**
   * Marks this comparison as stateful because it manages capture bindings
   * across both operand evaluations.
   */
  override isStateful(): boolean {
    return true;
  }

  /**
   * Restores the saved bindings and records the failed span comparison.
   */
  private fail(
    context: ParseContext,
    offset: number,
    snapshot: ReturnType<ParseContext['snapshotBindings']>,
  ): null {
    context.restoreBindings(snapshot);
    context.recordFailure(offset, this.describe());
    return null;
  }
}
