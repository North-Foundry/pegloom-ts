import { AbstractExpression } from './AbstractExpression';
import type { ExpressionInterface } from './ExpressionInterface';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';

/**
 * Implements the PEG quantifier `*`, which accepts zero or more occurrences
 * of its operand.
 */
export class ZeroOrMoreExpression extends AbstractExpression {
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
   * Repeats the operand and collects the nodes from each consuming match.
   * A failure or a match ending at the same offset stops repetition. The
   * result is empty when the first attempt stops the loop.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const nodes = [];
    let cursor = offset;
    while (true) {
      const result = context.matchExpression(this.operand, cursor);
      if (result === null || result.endOffset() === cursor) break;
      cursor = result.endOffset();
      nodes.push(...result.nodes());
    }
    return new MatchResult(offset, cursor, nodes);
  }

  /**
   * Appends the PEG postfix `*` to the operand's label for diagnostics and
   * traces.
   */
  override describe(): string {
    return `${this.operand.describe()}*`;
  }

  /**
   * Reports the operand's use of capture bindings to the parser.
   */
  override isStateful(): boolean {
    return this.stateful;
  }
}
