import { AbstractExpression } from './AbstractExpression';
import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Requires two expressions to match the same span. Both start at the same
 * input offset and must reach the same end offset.
 */
export class SpanEqualExpression extends AbstractExpression {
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
   * Returns the operand evaluated first.
   */
  left(): ExpressionInterface {
    return this.leftExpression;
  }

  /**
   * Returns the operand whose match is used when the spans agree.
   */
  right(): ExpressionInterface {
    return this.rightExpression;
  }

  /**
   * Evaluates the left operand, then evaluates the right at the same UTF-16
   * offset in the same capture scope. Returns the right match when the end
   * offsets agree. If either operand fails or the offsets differ, restores
   * the bindings saved before the comparison.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const snapshot = context.snapshotBindings();
    const left = context.matchExpression(this.leftExpression, offset);
    if (left === null) {
      return this.fail(context, offset, snapshot);
    }
    const right = context.matchExpression(this.rightExpression, offset);
    if (right === null || left.endOffset() !== right.endOffset()) {
      return this.fail(context, offset, snapshot);
    }
    return right;
  }

  /**
   * Joins the operand labels with `:` for diagnostics and traces.
   */
  override describe(): string {
    return `${this.leftExpression.describe()}:${this.rightExpression.describe()}`;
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
