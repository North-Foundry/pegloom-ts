import { AbstractExpression } from './AbstractExpression';
import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';

/**
 * Matches a list of expressions in order. Each expression starts where the
 * previous one ended, and the sequence succeeds when they all match.
 */
export class SequenceExpression extends AbstractExpression {
  private readonly stateful: boolean;

  /**
   * Stores the expressions and records whether any of them uses capture
   * bindings.
   */
  constructor(private readonly items: readonly ExpressionInterface[]) {
    super();
    this.stateful = items.some((expression) => expression.isStateful());
  }

  /**
   * Returns the expressions in evaluation order.
   */
  expressions(): readonly ExpressionInterface[] {
    return this.items;
  }

  /**
   * Advances through the input and collects the nodes produced by each match.
   * If an expression fails, restores the capture bindings saved before
   * the sequence began. An empty sequence succeeds at the starting offset.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const snapshot = this.stateful ? context.snapshotBindings() : null;
    const nodes = [];
    let cursor = offset;
    for (const expression of this.items) {
      const result = context.matchExpression(expression, cursor);
      if (result === null) {
        if (snapshot !== null) context.restoreBindings(snapshot);
        return null;
      }
      cursor = result.endOffset();
      nodes.push(...result.nodes());
    }
    return new MatchResult(offset, cursor, nodes);
  }

  /**
   * Returns the sequence label for diagnostics and traces.
   */
  override describe(): string {
    return 'sequence';
  }

  /**
   * Reports whether any expression in the sequence uses capture bindings.
   */
  override isStateful(): boolean {
    return this.stateful;
  }
}
