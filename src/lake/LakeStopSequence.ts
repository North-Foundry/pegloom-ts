import {
  AnyCharacterExpression,
  CharClassExpression,
  EndOfInputExpression,
  LiteralExpression,
  type ExpressionInterface,
} from '../expression/index';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';
import { expressionId } from './identity';

/**
 * Represents a continuation that can stop a lake.
 *
 * When the continuation matches, the lake ends where the sequence starts,
 * leaving the matched input for the surrounding grammar to consume.
 */
export class LakeStopSequence {
  private readonly signatureValue: string;

  /**
   * Copies the ordered expression list and computes its signature once.
   */
  public constructor(
    private readonly expressionList: readonly ExpressionInterface[],
  ) {
    this.expressionList = [...expressionList];
    this.signatureValue = this.buildSignature(this.expressionList);
  }

  /**
   * Returns the expressions in the order they are matched.
   */
  public expressions(): readonly ExpressionInterface[] {
    return this.expressionList;
  }

  /**
   * Returns the signature the lake analyzer uses to deduplicate stop
   * sequences that contain the same expression instances in the same order.
   */
  public signature(): string {
    return this.signatureValue;
  }

  /**
   * Returns the first expression for the preliminary check, or null if the
   * sequence is empty.
   */
  public firstExpression(): ExpressionInterface | null {
    return this.expressionList[0] ?? null;
  }

  /**
   * Returns whether the sequence contains zero expressions. An empty
   * sequence matches at the given offset without advancing it.
   */
  public isEmpty(): boolean {
    return this.expressionList.length === 0;
  }

  /**
   * Checks whether a literal, character class, wildcard, or end-of-input
   * expression can start at the given UTF-16 offset.
   *
   * Empty sequences and other expression types pass this check. A true
   * result means the caller can proceed to check the full sequence.
   */
  public canStartAt(context: ParseContext, offset: number): boolean {
    const first = this.firstExpression();
    if (first === null) return true;

    const input = context.input();
    if (first instanceof EndOfInputExpression) return offset === input.length;
    if (first instanceof LiteralExpression) {
      return first.matchesAt(context, offset);
    }
    if (first instanceof CharClassExpression) {
      return first.matchEnd(context, offset) !== null;
    }
    if (first instanceof AnyCharacterExpression)
      return offset >= 0 && offset < input.length;
    return true;
  }

  /**
   * Matches the full sequence from the given UTF-16 offset. Each expression
   * starts where the previous one ended, and failed probes leave parser
   * diagnostics untouched.
   *
   * Returns null on the first failure or a match result containing the span
   * of the entire continuation.
   */
  public match(context: ParseContext, offset: number): MatchResult | null {
    let cursor = offset;
    for (const expression of this.expressionList) {
      const result = context.matchExpressionSilently(expression, cursor);
      if (result === null) return null;
      cursor = result.endOffset();
    }
    return new MatchResult(offset, cursor);
  }

  /**
   * Combines each expression's class name and instance ID in matching order.
   */
  private buildSignature(expressions: readonly ExpressionInterface[]): string {
    return expressions
      .map(
        (expression) =>
          `${expression.constructor.name}#${expressionId(expression)}`,
      )
      .join('|');
  }
}
