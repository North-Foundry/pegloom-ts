import { AbstractExpression } from './AbstractExpression';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';

/**
 * Matches an exact sequence of UTF-16 code units. The comparison can inherit
 * the parse context's case setting or override it for this literal.
 */
export class LiteralExpression extends AbstractExpression {
  private readonly description: string;

  /**
   * Stores the literal text and its optional case-sensitivity override.
   * Prepares the quoted description used in diagnostics.
   */
  constructor(
    private readonly literalValueText: string,
    private readonly ignoreCaseValue: boolean | null = null,
  ) {
    super();
    this.description = `"${literalValueText}"`;
  }

  /**
   * Returns the text this expression expects in the input.
   */
  literal(): string {
    return this.literalValueText;
  }

  /**
   * Returns the case override. `true` ignores ASCII case, `false` requires
   * an exact match, and `null` inherits the current parse setting.
   */
  ignoreCase(): boolean | null {
    return this.ignoreCaseValue;
  }

  /**
   * Consumes the literal when it starts at the offset. On failure, records
   * the expected literal at that position for diagnostics.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    if (!this.matchesAt(context, offset)) {
      context.recordFailure(offset, this.describe());
      return null;
    }
    return new MatchResult(offset, offset + this.literalValueText.length);
  }

  /**
   * Tests the literal without recording a failure or allocating a match.
   * Negative offsets and spans beyond the input fail. Case-insensitive
   * matching folds ASCII letters only.
   */
  matchesAt(context: ParseContext, offset: number): boolean {
    const input = context.input();
    const literal = this.literalValueText;
    const ignoreCase = this.ignoreCaseValue ?? context.currentIgnoreCase();
    if (offset < 0 || offset + literal.length > input.length) return false;
    if (!ignoreCase) return input.startsWith(literal, offset);

    for (let index = 0; index < literal.length; index++) {
      const source = input.charCodeAt(offset + index);
      const target = literal.charCodeAt(index);
      if (source === target) continue;
      const foldedSource = source >= 65 && source <= 90 ? source + 32 : source;
      const foldedTarget = target >= 65 && target <= 90 ? target + 32 : target;
      if (foldedSource !== foldedTarget) return false;
    }
    return true;
  }

  /**
   * Returns the literal in double quotes for diagnostics and traces.
   */
  override describe(): string {
    return this.description;
  }
}
