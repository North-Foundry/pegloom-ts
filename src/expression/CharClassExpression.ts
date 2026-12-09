import { AbstractExpression } from './AbstractExpression';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';

/**
 * Matches a bracketed character class at the current input position.
 * Matching uses JavaScript regular expressions in Unicode and sticky mode.
 */
export class CharClassExpression extends AbstractExpression {
  private readonly regex: RegExp;
  private readonly regexIgnoreCase: RegExp;

  /**
   * Validates the bracketed pattern and compiles case-sensitive and
   * case-insensitive variants so the context can choose at match time.
   *
   * @throws {TypeError} For an invalid character class pattern.
   */
  constructor(
    private readonly patternText: string,
    private readonly ignoreCaseValue: boolean | null = null,
  ) {
    super();
    if (!/^\[(?:\\.|[^\]])+\]$/.test(patternText)) {
      throw new TypeError(`Invalid character class pattern: ${patternText}`);
    }
    try {
      this.regex = new RegExp(patternText, 'uy');
      this.regexIgnoreCase = new RegExp(patternText, 'iuy');
    } catch {
      throw new TypeError(`Invalid character class pattern: ${patternText}`);
    }
  }

  /**
   * Returns the original pattern, including its brackets.
   */
  pattern(): string {
    return this.patternText;
  }

  /**
   * Returns the case override. `true` ignores case, `false` matches
   * case-sensitively, and `null` inherits the current parse setting.
   */
  ignoreCase(): boolean | null {
    return this.ignoreCaseValue;
  }

  /**
   * Matches the class at the given UTF-16 offset. Records the class as
   * expected at that offset when matching fails.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const end = this.matchEnd(context, offset);
    if (end === null) {
      return this.fail(context, offset);
    }
    return new MatchResult(offset, end);
  }

  /**
   * Tests for a match starting exactly at the given UTF-16 offset.
   * Returns the exclusive end offset or `null`. This check leaves failure
   * diagnostics untouched and skips allocating a match result.
   */
  matchEnd(context: ParseContext, offset: number): number | null {
    const regex =
      (this.ignoreCaseValue ?? context.currentIgnoreCase())
        ? this.regexIgnoreCase
        : this.regex;
    regex.lastIndex = offset;
    const matched = regex.exec(context.input());
    if (!matched || matched.index !== offset) {
      return null;
    }
    return offset + matched[0].length;
  }

  /**
   * Uses the original bracketed pattern in diagnostics and traces.
   */
  override describe(): string {
    return this.patternText;
  }

  /**
   * Records the expected class at the offset and returns a failed match.
   */
  private fail(context: ParseContext, offset: number): null {
    context.recordFailure(offset, this.describe());
    return null;
  }
}
