import { AbstractExpression } from './AbstractExpression';
import type { ParseContext } from '../parser/ParseContext';
import { MatchResult } from '../result/MatchResult';

/**
 * Matches a JavaScript regular expression at the current input position.
 * The pattern runs in Unicode mode, and sticky matching starts at the
 * requested UTF-16 offset.
 */
export class RegexExpression extends AbstractExpression {
  private readonly regex: RegExp;
  private readonly regexIgnoreCase: RegExp;
  private readonly description: string;
  private readonly canMatchEmptyValue: boolean;

  /**
   * Compiles the pattern with and without case folding. It also checks the
   * case-sensitive variant against empty input for grammar analysis.
   *
   * @throws {TypeError} For an invalid JavaScript regex pattern.
   */
  constructor(
    private readonly patternText: string,
    private readonly ignoreCaseValue: boolean | null = null,
  ) {
    super();
    try {
      this.regex = new RegExp(patternText, 'uy');
      this.regexIgnoreCase = new RegExp(patternText, 'iuy');
    } catch {
      throw new TypeError(`Invalid regex pattern: ${patternText}`);
    }
    this.description = `regex(${patternText})`;
    this.canMatchEmptyValue = this.regex.exec('')?.[0] === '';
    this.regex.lastIndex = 0;
    this.regexIgnoreCase.lastIndex = 0;
  }

  /**
   * Returns the pattern text supplied to the constructor.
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
   * Reports whether the case-sensitive pattern matches the empty string.
   */
  canMatchEmpty(): boolean {
    return this.canMatchEmptyValue;
  }

  /**
   * Applies the effective case setting and attempts a match starting exactly
   * at the given UTF-16 offset. Returns the matched span or records the
   * expectation and returns `null` on failure.
   */
  override match(context: ParseContext, offset: number): MatchResult | null {
    const regex =
      (this.ignoreCaseValue ?? context.currentIgnoreCase())
        ? this.regexIgnoreCase
        : this.regex;
    regex.lastIndex = offset;
    const matched = regex.exec(context.input());
    if (!matched || matched.index !== offset) {
      return this.fail(context, offset);
    }
    return new MatchResult(offset, offset + matched[0].length);
  }

  /**
   * Returns the pattern in `regex(...)` form for diagnostics and traces.
   */
  override describe(): string {
    return this.description;
  }

  /**
   * Records the expected pattern at the given offset and returns a failure.
   */
  private fail(context: ParseContext, offset: number): null {
    context.recordFailure(offset, this.describe());
    return null;
  }
}
