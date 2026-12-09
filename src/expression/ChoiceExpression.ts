import { AbstractExpression } from './AbstractExpression';
import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Implements PEG ordered choice by returning the first successful alternative.
 */
export class ChoiceExpression extends AbstractExpression {
  private readonly stateful: boolean;

  /**
   * Stores the alternatives in priority order and records whether any of
   * them uses capture bindings.
   */
  constructor(private readonly items: readonly ExpressionInterface[]) {
    super();
    this.stateful = items.some((expression) => expression.isStateful());
  }

  /**
   * Returns the alternatives in the order they are tried.
   */
  alternatives(): readonly ExpressionInterface[] {
    return this.items;
  }

  /**
   * Tries each alternative at the same input offset. Restores the saved
   * capture bindings after a failed attempt when the choice is stateful.
   * Returns the first match, including a zero-length match, or `null`
   * if every alternative fails.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const snapshot = this.stateful ? context.snapshotBindings() : null;
    for (const alternative of this.items) {
      const result = context.matchExpression(alternative, offset);
      if (result !== null) return result;
      if (snapshot !== null) context.restoreBindings(snapshot);
    }
    return null;
  }

  /**
   * Returns the choice label for diagnostics and traces.
   */
  override describe(): string {
    return 'choice';
  }

  /**
   * Reports whether any alternative uses capture bindings.
   */
  override isStateful(): boolean {
    return this.stateful;
  }
}
