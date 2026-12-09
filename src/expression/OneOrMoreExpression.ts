import { AbstractExpression } from './AbstractExpression';
import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';

/**
 * Implements the PEG quantifier `+`, which requires the operand to match
 * at least once.
 */
export class OneOrMoreExpression extends AbstractExpression {
  private readonly stateful: boolean;

  /**
   * Stores the operand and records whether matching it uses capture bindings.
   */
  constructor(private readonly operand: ExpressionInterface) {
    super();
    this.stateful = operand.isStateful();
  }

  /**
   * Returns the expression evaluated on each iteration.
   */
  expression(): ExpressionInterface {
    return this.operand;
  }

  /**
   * Fails if the first attempt fails. Keeps the first match even when it
   * consumes no text. Subsequent attempts add nodes from consuming matches
   * and stop on failure or a match that leaves the offset unchanged.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const first = context.matchExpression(this.operand, offset);
    if (first === null) return null;
    const nodes = [...first.nodes()];
    let cursor = first.endOffset();
    while (true) {
      const result = context.matchExpression(this.operand, cursor);
      if (result === null || result.endOffset() === cursor) break;
      cursor = result.endOffset();
      nodes.push(...result.nodes());
    }
    return new MatchResult(offset, cursor, nodes);
  }

  /**
   * Appends the PEG postfix `+` to the operand's label for diagnostics and
   * traces.
   */
  override describe(): string {
    return `${this.operand.describe()}+`;
  }

  /**
   * Reports the operand's use of capture bindings to the parser.
   */
  override isStateful(): boolean {
    return this.stateful;
  }
}
