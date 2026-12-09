import { AbstractExpression } from './AbstractExpression';
import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import type { MatchResult } from '../result/MatchResult';

/**
 * Implements the PEG quantifier `?`, which accepts zero or one occurrence
 * of its operand.
 */
export class OptionalExpression extends AbstractExpression {
  private readonly stateful: boolean;

  /**
   * Stores the operand and records whether matching it uses capture bindings.
   */
  constructor(private readonly operand: ExpressionInterface) {
    super();
    this.stateful = operand.isStateful();
  }

  /**
   * Returns the expression made optional by this quantifier.
   */
  expression(): ExpressionInterface {
    return this.operand;
  }

  /**
   * Tries the operand once at the supplied offset. If it fails, restores any
   * saved capture bindings and returns a zero-length match at that offset.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const snapshot = this.stateful ? context.snapshotBindings() : null;
    const result = context.matchExpression(this.operand, offset);
    if (result !== null) return result;
    if (snapshot !== null) context.restoreBindings(snapshot);
    return context.emptyMatch(offset);
  }

  /**
   * Appends the PEG postfix `?` to the operand's label for diagnostics and
   * traces.
   */
  override describe(): string {
    return `${this.operand.describe()}?`;
  }

  /**
   * Reports whether the operand uses capture bindings.
   */
  override isStateful(): boolean {
    return this.stateful;
  }
}
